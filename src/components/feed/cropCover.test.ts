// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cropCover } from './coverCrop';

afterEach(() => vi.restoreAllMocks());

it('rejects a cover that cannot be decoded and releases its temporary URL', async () => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cover');
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (
    this: HTMLImageElement,
  ) {
    this.onerror?.(new Event('error'));
  });
  await expect(
    cropCover(new File(['bad'], 'cover.jpg', { type: 'image/jpeg' }), 50, 50, 1),
  ).rejects.toThrow();
  expect(revoke).toHaveBeenCalledWith('blob:cover');
});
