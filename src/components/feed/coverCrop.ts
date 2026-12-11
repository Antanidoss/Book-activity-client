export function coverCrop(width: number, height: number, x: number, y: number, zoom: number) {
  const cropWidth = Math.min(width, (height * 16) / 9) / zoom;
  const cropHeight = (cropWidth * 9) / 16;

  return {
    x: ((width - cropWidth) * x) / 100,
    y: ((height - cropHeight) * y) / 100,
    width: cropWidth,
    height: cropHeight,
  };
}

export async function cropCover(file: File, x: number, y: number, zoom: number): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Image could not be loaded'));
      image.src = url;
    });
    const crop = coverCrop(image.naturalWidth, image.naturalHeight, x, y, zoom);
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 675;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, 1200, 675);
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
    if (!blob || blob.size > 5 * 1024 * 1024) throw new Error('Image could not be encoded');

    return new File([blob], type === 'image/png' ? 'cover.png' : 'cover.jpg', { type });
  } finally {
    URL.revokeObjectURL(url);
  }
}
