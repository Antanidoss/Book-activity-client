// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { storyImage } from './storyImage';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('rejects unsupported types and files over 5 MiB before decoding', async () => {
  const decode = vi.fn();
  vi.stubGlobal('createImageBitmap', decode);
  await expect(
    storyImage(new File(['test'], 'a.svg', { type: 'image/svg+xml' })),
  ).rejects.toThrow();
  await expect(
    storyImage(new File([new ArrayBuffer(5 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' })),
  ).rejects.toThrow();
  expect(decode).not.toHaveBeenCalled();
});

it('resizes and re-encodes large slides as JPEG, then releases the bitmap', async () => {
  const bitmap = { width: 2400, height: 1200, close: vi.fn() };
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
    fillRect: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  const jpeg = 'data:image/jpeg;base64,';
  const encode = vi
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValueOnce(jpeg + 'a'.repeat(500000))
    .mockReturnValueOnce(jpeg + 'YQ==');
  expect(await storyImage(new File(['a'], 'a.webp', { type: 'image/webp' }))).toBe(jpeg + 'YQ==');
  expect(encode).toHaveBeenLastCalledWith('image/jpeg', expect.any(Number));
  expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1200, 600);
  expect(bitmap.close).toHaveBeenCalledOnce();
});
