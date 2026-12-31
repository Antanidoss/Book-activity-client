import { afterEach, expect, it, vi } from 'vitest';
import { instanceAxios } from 'api/instanceAxios';
import { readerApi } from './api';

vi.mock('antd', () => ({ message: { error: vi.fn() } }));

const adapter = instanceAxios.defaults.adapter;
afterEach(() => {
  instanceAxios.defaults.adapter = adapter;
});

it('completes the existing reading with the precise version from the shelf', async () => {
  const version = '2026-12-31T14:10:00.123456Z';
  instanceAxios.defaults.adapter = async (config) => {
    expect(config.method).toBe('put');
    expect(config.url).toBe('/api/reader/book%2Fone/complete');
    expect(JSON.parse(config.data)).toBe(version);

    return { config, status: 204, statusText: 'No Content', headers: {}, data: '' };
  };

  await readerApi.completeReading('book/one', version);
});

it('treats a missing reader file as an empty reader', async () => {
  instanceAxios.defaults.adapter = async (config) => {
    expect(config.url).toBe('/api/reader/book%2Fone/position');
    expect(config.validateStatus?.(404)).toBe(true);

    return { config, status: 404, statusText: 'Not Found', headers: {}, data: '' };
  };

  expect(await readerApi.state('book/one')).toBeNull();
});

it('requests authenticated PDF ranges of one file version and rejects mismatched bytes', async () => {
  const size = 512 * 1024;
  const calls: string[] = [];
  instanceAxios.defaults.adapter = async (config) => {
    expect(config.url).toBe('/api/reader/book%2Fone/file');
    expect(config.params).toEqual({ version: 'v1' });
    expect(config.withCredentials).toBe(true);
    calls.push(String(config.headers.Range));
    const first = calls.length === 1;

    return {
      config,
      status: 206,
      statusText: 'Partial Content',
      headers: {
        'content-range': `bytes ${first ? '0-' + (size - 1) : size + '-' + (size + 1)}/${size + 2}`,
      },
      data: new ArrayBuffer(first ? size : 2),
    };
  };

  const { data, range } = await readerApi.file('book/one', 'v1', true);
  expect(data.byteLength).toBe(size);
  expect(range?.length).toBe(size + 2);
  const { signal } = new AbortController();
  expect((await range!.read(size, size + 2, signal)).byteLength).toBe(2);
  expect(calls).toEqual([`bytes=0-${size - 1}`, `bytes=${size}-${size + 1}`]);
  await expect(range!.read(0, 2, signal)).rejects.toThrow();
});

it('accepts a complete PDF from an older server and downloads EPUB without a range', async () => {
  const data = new ArrayBuffer(8);
  instanceAxios.defaults.adapter = async (config) => {
    if (config.params.version === 'epub') expect(config.headers.Range).toBeUndefined();

    return { config, status: 200, statusText: 'OK', headers: {}, data };
  };

  expect(await readerApi.file('book', 'pdf', true)).toEqual({ data });
  expect(await readerApi.file('book', 'epub', false)).toEqual({ data });
});

it('sends the file and position versions when saving progress', async () => {
  instanceAxios.defaults.adapter = async (config) => {
    expect(config.method).toBe('put');
    expect(config.url).toBe('/api/reader/book/position');
    expect(JSON.parse(config.data)).toEqual({
      fileVersion: 'file-v1',
      positionVersion: 'position-v2',
      position: 'page:4',
      fraction: 0.4,
      page: 4,
    });

    return {
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: { positionVersion: 'position-v3' },
    };
  };

  const state = {
    version: 'file-v1',
    fileName: 'book.pdf',
    position: null,
    positionVersion: 'position-v2',
  };
  expect(await readerApi.position('book', state, 'page:4', 0.4)).toEqual({
    positionVersion: 'position-v3',
  });
});

it('sends note and file versions when editing an anchored note', async () => {
  instanceAxios.defaults.adapter = async (config) => {
    expect(config.url).toBe('/api/reader/book/notes/00000000-0000-0000-0000-000000000001');
    expect(config.method).toBe('put');
    expect(JSON.parse(config.data)).toEqual({
      text: 'updated',
      version: 'note-v2',
      fileVersion: 'file-v1',
      position: 'page:4',
    });

    return { config, status: 204, statusText: 'No Content', headers: {}, data: '' };
  };

  await readerApi.updateNote(
    'book',
    {
      id: '00000000-0000-0000-0000-000000000001',
      version: 'note-v2',
      text: 'old',
      fileVersion: 'file-v1',
      position: 'page:4',
      updatedAt: '',
    },
    'updated',
  );
});

it('only appends repeated shelfIds for selected shelves in all three formats', async () => {
  const urls: string[] = [];
  instanceAxios.defaults.adapter = async (config) => {
    urls.push(instanceAxios.getUri({ ...config, baseURL: '' }));

    return { config, status: 200, statusText: 'OK', headers: {}, data: { activeBookId: 'id' } };
  };

  const ids = ['first', 'second'];
  const file = new File(['pdf'], 'book.pdf');
  await readerApi.create('book', file, ids);
  await readerApi.paper('book', 80, 10, ids);
  await readerApi.completed('book', ids);
  await readerApi.create('book', file, []);
  await readerApi.completed('book');
  expect(urls).toEqual([
    '/api/reader?shelfIds=first&shelfIds=second',
    '/api/reader/paper?shelfIds=first&shelfIds=second',
    '/api/reader/completed?shelfIds=first&shelfIds=second',
    '/api/reader',
    '/api/reader/completed',
  ]);
});

it('sends paper pages as JSON to the paper book endpoints', async () => {
  const requests: unknown[] = [];
  instanceAxios.defaults.adapter = async (config) => {
    requests.push([
      config.method,
      instanceAxios.getUri({ ...config, baseURL: '' }),
      JSON.parse(config.data),
    ]);

    return { config, status: 200, statusText: 'OK', headers: {}, data: { activeBookId: 'paper' } };
  };

  expect(await readerApi.paper('book', 180, 18)).toEqual({ activeBookId: 'paper' });
  await readerApi.updatePaperPage('paper', 60, '2026-01-01T00:00:00.123456Z');
  expect(requests).toEqual([
    ['post', '/api/reader/paper', { bookId: 'book', totalPages: 180, currentPage: 18 }],
    ['put', '/api/reader/paper/paper/page?expectedUpdate=2026-01-01T00:00:00.123456Z', 60],
  ]);
});
