import type { PercentCrop } from 'react-image-crop';

export function cropPixels(width: number, height: number, crop: PercentCrop) {
  return {
    x: (width * crop.x) / 100,
    y: (height * crop.y) / 100,
    width: (width * crop.width) / 100,
    height: (height * crop.height) / 100,
  };
}

export async function cropImage(
  image: HTMLImageElement,
  crop: PercentCrop,
  width: number,
  height: number,
): Promise<File> {
  if (!crop.width || !crop.height) throw new Error('Empty crop');
  const area = cropPixels(image.naturalWidth, image.naturalHeight, crop);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob || blob.size > 5 * 1024 * 1024) throw new Error('Image could not be encoded');

  return new File([blob], 'image.png', { type: 'image/png' });
}
