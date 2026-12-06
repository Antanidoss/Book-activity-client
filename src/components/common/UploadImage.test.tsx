// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ accepted: vi.fn() }));
vi.mock('antd', () => {
  const Upload = Object.assign(
    ({ beforeUpload, onChange }: any) => (
      <button
        onClick={() => {
          const file = new File(['text'], 'file.txt', { type: 'text/plain' });
          if (beforeUpload(file) !== 'ignore') {
            mocks.accepted();
            onChange({ file, fileList: [file] });
          }
        }}
      >
        Choose invalid file
      </button>
    ),
    { LIST_IGNORE: 'ignore' },
  );

  return {
    Upload,
    Form: { Item: ({ children }: any) => <div>{children}</div> },
    message: { error: vi.fn() },
  };
});
import { UploadImage } from './UploadImage';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it('keeps rejected files out of the form and OCR callback', () => {
  const onChange = vi.fn();
  render(<UploadImage fieldName="image" onChange={onChange} />);
  fireEvent.click(screen.getByText('Choose invalid file'));
  expect(mocks.accepted).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});
