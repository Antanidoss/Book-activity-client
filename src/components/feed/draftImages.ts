export type DraftIllustration = { file: File; source: string };

const originals = new WeakMap<HTMLImageElement, File>();

export async function readIllustration(file: File): Promise<DraftIllustration> {
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  return { file, source };
}

export function insertIllustrations(
  field: HTMLElement,
  insertionPoint: Range | null,
  images: DraftIllustration[],
  removeLabel: string,
) {
  const range =
    insertionPoint && field.contains(insertionPoint.commonAncestorContainer)
      ? insertionPoint
      : document.createRange();
  if (range !== insertionPoint) range.selectNodeContents(field);
  range.collapse(false);
  field.focus();
  const selected = window.getSelection();
  selected?.removeAllRanges();
  selected?.addRange(range);
  const fragment = document.createElement('div');
  for (const { file } of images) {
    const block = document.createElement('span');
    block.dataset.postImage = '';
    block.dataset.justInserted = '';
    block.contentEditable = 'false';
    const image = document.createElement('img');
    image.alt = file.name;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', removeLabel + file.name);
    block.append(image, remove);
    fragment.append(block);
  }

  document.execCommand('insertHTML', false, fragment.innerHTML);
  const blocks = Array.from(field.querySelectorAll<HTMLElement>('[data-just-inserted]'));
  blocks.forEach((block, index) => {
    delete block.dataset.justInserted;
    const image = block.querySelector('img');
    if (image) {
      image.src = images[index].source;
      originals.set(image, images[index].file);
    }
  });
  const last = blocks[blocks.length - 1];
  if (last && selected) {
    const caret = document.createRange();
    if (last.nextSibling?.nodeType === Node.TEXT_NODE) caret.setStart(last.nextSibling, 0);
    else {
      const line = document.createElement('br');
      last.after(line);
      caret.setStartBefore(line);
    }

    caret.collapse(true);
    selected.removeAllRanges();
    selected.addRange(caret);

    return caret.cloneRange();
  }

  return null;
}

export function illustrationFile(image: HTMLImageElement) {
  const original = originals.get(image);
  if (original) return original;

  // Undo and rich-text formatting can recreate the image element from its markup.
  const data = image.src;
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (char) =>
    char.charCodeAt(0),
  );
  const file = new File([bytes], image.alt, { type: data.slice(5, data.indexOf(';')) });
  originals.set(image, file);

  return file;
}
