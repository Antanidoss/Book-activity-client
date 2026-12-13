import { postAssetVersion } from './postAssetVersion';
import type { Part } from './postContent';

export function restorePostDraft(
  field: HTMLElement,
  content: string,
  imageBase: string,
  version?: string,
  removeLabel = 'Remove illustration ',
) {
  let parts: Part[];
  let structured = false;
  try {
    const parsed = JSON.parse(content);
    structured = Array.isArray(parsed);
    parts = Array.isArray(parsed) ? parsed : [{ text: content }];
  } catch {
    parts = [{ text: content }];
  }

  function render(part: Part): Node {
    if ('list' in part) {
      const list = document.createElement(part.list === 'ordered' ? 'ol' : 'ul');
      for (const item of part.items) {
        const li = document.createElement('li');
        li.append(...item.map(render));
        list.append(li);
      }

      return list;
    }

    if (part.imageIndex != null) {
      const block = document.createElement('span');
      block.dataset.postImage = String(part.imageIndex);
      block.contentEditable = 'false';
      const image = document.createElement('img');
      image.src = imageBase + part.imageIndex + postAssetVersion(version);
      image.alt = '';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', removeLabel + (part.imageIndex + 1));
      block.append(image, remove);

      return block;
    }

    if (typeof part.text !== 'string') throw new TypeError('Invalid post text');
    let node: Node = document.createTextNode(part.text);
    for (const [enabled, tag] of [
      [part.bold, 'b'],
      [part.italic, 'i'],
      [part.heading, 'strong'],
      [part.quote, 'blockquote'],
    ] as const) {
      if (enabled) {
        const wrapper = document.createElement(tag);
        if (tag === 'strong') wrapper.dataset.postHeading = 'true';
        wrapper.append(node);
        node = wrapper;
      }
    }

    return node;
  }

  try {
    field.replaceChildren(...parts.map(render));
  } catch {
    field.textContent = content;

    return false;
  }

  return structured;
}
