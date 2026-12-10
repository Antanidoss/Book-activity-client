import { afterEach, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';
import type { RcFile } from 'antd/es/upload';
import { instanceAxios } from './instanceAxios';
import { ocrApi } from './ocr';
import { bookApi } from './books';

vi.mock('antd', () => ({ message: { error: vi.fn() } }));
const originalAdapter = instanceAxios.defaults.adapter;
afterEach(() => {
  instanceAxios.defaults.adapter = originalAdapter;
  delete instanceAxios.defaults.headers.post['Content-Type'];
});

it.each(['ocr', 'book'])('keeps JSON requests working after %s upload', async (upload) => {
  const requests: { contentType: unknown; data: unknown }[] = [];
  const adapter: AxiosAdapter = async (config) => {
    requests.push({ contentType: config.headers.getContentType(), data: config.data });

    return { config, status: 200, statusText: 'OK', headers: {}, data: { success: true } };
  };

  instanceAxios.defaults.adapter = adapter;
  const image = Object.assign(new File(['image'], 'cover.png', { type: 'image/png' }), {
    uid: 'image',
  }) as RcFile;
  if (upload === 'ocr') {
    await ocrApi.getTextOnImage({
      file: { uid: 'image', name: image.name, originFileObj: image },
      fileList: [],
    });
  } else {
    await bookApi.addBook({
      title: 'Book',
      description: 'Description',
      image,
      authorIds: ['author'],
      categoryIds: ['category'],
    });
  }

  await instanceAxios.post('/activeBook/add', {
    bookId: 'book',
  });
  expect(requests[0].data).toBeInstanceOf(FormData);
  expect(requests[1].contentType).toBe('application/json');
  expect(JSON.parse(requests[1].data as string)).toEqual({
    bookId: 'book',
  });
});

it('includes ISBN in book uploads when supplied', async () => {
  let sent: FormData | undefined;
  instanceAxios.defaults.adapter = async (config) => {
    sent = config.data as FormData;

    return { config, status: 200, statusText: 'OK', headers: {}, data: {} };
  };

  await bookApi.addBook({
    title: 'Book',
    description: 'Description',
    isbn: '9780306406157',
    image: new Blob(['image']),
    authorIds: ['author'],
    categoryIds: ['category'],
  });
  expect(sent?.get('isbn')).toBe('9780306406157');
});
