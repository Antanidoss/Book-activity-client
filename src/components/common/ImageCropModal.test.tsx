// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('app/language', () => ({ useLanguage: () => ({ language: 'en' }) }));
vi.mock('antd', () => ({
  Modal: ({ open, children, onOk, onCancel, okButtonProps }: any) =>
    open ? (
      <div role="dialog">
        {children}
        <button disabled={okButtonProps.disabled} onClick={onOk}>
          Apply
        </button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    ) : null,
  Alert: ({ message }: any) => <div role="alert">{message}</div>,
}));
import ImageCropModal from './ImageCropModal';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('shows a circular selection and saves the selected avatar area', async () => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:image');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const draw = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: draw,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) =>
    callback(new Blob(['cropped'], { type: 'image/png' })),
  );
  const confirm = vi.fn();
  const { container } = render(
    <ImageCropModal
      file={new File(['image'], 'avatar.png', { type: 'image/png' })}
      circle
      onCancel={vi.fn()}
      onConfirm={confirm}
    />,
  );
  const image = await screen.findByAltText('Image to crop');
  Object.defineProperties(image, { naturalWidth: { value: 1000 }, naturalHeight: { value: 500 } });
  fireEvent.load(image);
  expect(container.querySelector('.ReactCrop--circular-crop')).not.toBeNull();
  fireEvent.click(screen.getByText('Apply'));
  await waitFor(() =>
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/png' })),
  );
  expect(draw).toHaveBeenCalledWith(image, 250, 0, 500, 500, 0, 0, 512, 512);
});

it('allows cancelling without saving', () => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:image');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const cancel = vi.fn();
  const confirm = vi.fn();
  render(
    <ImageCropModal file={new File(['x'], 'cover.png')} onCancel={cancel} onConfirm={confirm} />,
  );
  fireEvent.click(screen.getByText('Cancel'));
  expect(cancel).toHaveBeenCalledOnce();
  expect(confirm).not.toHaveBeenCalled();
});

it('reports an encoding failure without saving', async () => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:image');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(null));
  const confirm = vi.fn();
  render(
    <ImageCropModal
      file={new File(['image'], 'cover.png')}
      onCancel={vi.fn()}
      onConfirm={confirm}
    />,
  );
  const image = await screen.findByAltText('Image to crop');
  Object.defineProperties(image, { naturalWidth: { value: 1600 }, naturalHeight: { value: 900 } });
  fireEvent.load(image);
  fireEvent.click(screen.getByText('Apply'));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(confirm).not.toHaveBeenCalled();
});

it('keeps an entire post illustration unchanged when the initial frame is applied', async () => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:image');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const confirm = vi.fn();
  const file = new File(['image'], 'illustration.jpg', { type: 'image/jpeg' });
  render(<ImageCropModal file={file} free onCancel={vi.fn()} onConfirm={confirm} />);
  const image = await screen.findByAltText('Image to crop');
  Object.defineProperties(image, { naturalWidth: { value: 800 }, naturalHeight: { value: 1200 } });
  fireEvent.load(image);
  fireEvent.click(screen.getByText('Apply'));
  await waitFor(() => expect(confirm).toHaveBeenCalledWith(file));
});

it('preserves cropped image dimensions when encoding fits the upload limit', async () => {
  const draw = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: draw,
  } as unknown as CanvasRenderingContext2D);
  const encode = vi
    .spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation((callback) => callback(new Blob(['jpeg'], { type: 'image/jpeg' })));
  const { cropImage } = await import('./imageCrop');
  const image = document.createElement('img');
  Object.defineProperties(image, { naturalWidth: { value: 3000 }, naturalHeight: { value: 2000 } });
  const file = await cropImage(
    image,
    { unit: '%', x: 10, y: 25, width: 80, height: 50 },
    2400,
    1000,
    'image/jpeg',
  );
  expect(draw).toHaveBeenCalledWith(image, 300, 500, 2400, 1000, 0, 0, 2400, 1000);
  expect(file.type).toBe('image/jpeg');
  expect(encode).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.92);
});

it('reduces an oversized crop until it fits the upload limit', async () => {
  const draw = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: draw,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementationOnce((callback) => callback(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)])))
    .mockImplementationOnce((callback) => callback(new Blob(['small'])));
  const { cropImage } = await import('./imageCrop');
  const image = document.createElement('img');
  Object.defineProperties(image, { naturalWidth: { value: 2000 }, naturalHeight: { value: 1000 } });
  const result = await cropImage(
    image,
    { unit: '%', x: 0, y: 0, width: 100, height: 100 },
    2000,
    1000,
    'image/png',
    true,
  );
  expect(result.size).toBeLessThanOrEqual(5 * 1024 * 1024);
  expect(draw).toHaveBeenLastCalledWith(image, 0, 0, 2000, 1000, 0, 0, 1600, 800);
});
