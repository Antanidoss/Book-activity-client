// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Form } from 'antd';
import { afterEach, expect, it, vi } from 'vitest';
import { UploadImage } from './UploadImage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('previews the last selected cover when the first file takes longer to read', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const pending = new Map<string, () => void>();
  const urls = new Map([
    ['first.png', 'data:image/png;base64,AQ=='],
    ['second.png', 'data:image/png;base64,Ag=='],
  ]);
  vi.stubGlobal(
    'FileReader',
    class extends EventTarget {
      result: string | undefined;
      readAsDataURL(file: File) {
        pending.set(file.name, () => {
          this.result = urls.get(file.name);
          this.dispatchEvent(new Event('load'));
        });
      }
    },
  );
  const { container } = render(
    <Form>
      <UploadImage fieldName="image" uploadListType="picture-card" />
    </Form>,
  );
  for (const name of urls.keys()) {
    fireEvent.change(container.querySelector('input[type=file]')!, {
      target: { files: [new File([name], name, { type: 'image/png' })] },
    });
    await waitFor(() => expect(pending.has(name)).toBe(true));
  }

  act(() => pending.get('second.png')!());
  const preview = screen.getByRole('img', { name: 'Предпросмотр загруженного изображения' });
  expect(preview.getAttribute('src')).toBe(urls.get('second.png'));
  act(() => pending.get('first.png')!());
  expect(preview.getAttribute('src')).toBe(urls.get('second.png'));
});
