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
  type: 'image/png' | 'image/jpeg' = 'image/png',
  fit = false,
): Promise<File> {
  if (!crop.width || !crop.height) throw new Error('Empty crop');
  const area = cropPixels(image.naturalWidth, image.naturalHeight, crop);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  while (true) {
    context.drawImage(
      image,
      area.x,
      area.y,
      area.width,
      area.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
    if (!blob) throw new Error('Image could not be encoded');
    if (blob.size <= 5 * 1024 * 1024)
      return new File([blob], type === 'image/png' ? 'image.png' : 'image.jpg', { type });
    if (!fit || (canvas.width <= 1 && canvas.height <= 1)) throw new Error('Image is too large');
    canvas.width = Math.max(1, Math.floor(canvas.width * 0.8));
    canvas.height = Math.max(1, Math.floor(canvas.height * 0.8));
  }
}
