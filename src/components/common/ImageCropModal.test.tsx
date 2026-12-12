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
