const extensions = ['.pdf', '.epub', '.fb2'];
export const bookFileAccept = extensions.join(',');
export const maxBookBytes = 50 * 1024 * 1024;

export function isBookFile(file: File) {
  return (
    file.size > 0 &&
    file.size <= maxBookBytes &&
    extensions.some((extension) => file.name.toLowerCase().endsWith(extension))
  );
}
