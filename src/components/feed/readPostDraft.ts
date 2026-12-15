import { illustrationFile } from './draftImages';
import type { Part } from './postContent';

type Marks = { bold?: boolean; italic?: boolean; heading?: boolean; quote?: boolean };

export function readPostDraft(editor: HTMLElement | null) {
  const parts: Part[] = [];
  const imageOrder: number[] = [];
  const images: File[] = [];
  const imageUrls: string[] = [];
  let partCount = 0;
  let hasText = false;
  const append = (target: Part[], part: Part) => {
    target.push(part);
    partCount++;
  };

  const visit = (node: Node, target: Part[], marks: Marks) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? '';
      hasText ||= !!text.trim();
      append(target, { text, ...marks });

      return;
    }

    if (!(node instanceof HTMLElement)) return;
    if (node.hasAttribute('data-post-image')) {
      const image = node.querySelector('img');
      if (image) {
        append(target, { imageIndex: imageOrder.length });
        const retained = node.dataset.postImage;
        imageOrder.push(retained ? Number(retained) : -1);
        if (!retained) images.push(illustrationFile(image));
        imageUrls.push(image.src);
      }

      return;
    }

    if (node.matches('ol,ul')) {
      const items: Part[][] = [];
      for (const li of node.children) {
        // Browser indentation can place a nested list beside its parent list item.
        if (li.matches('ol,ul')) {
          if (!items.length) items.push([]);
          visit(li, items[items.length - 1], marks);
          continue;
        }

        if (li.tagName !== 'LI') continue;
        const item: Part[] = [];
        if (!(li.childNodes.length === 1 && li.firstElementChild?.tagName === 'BR'))
          li.childNodes.forEach((child) => visit(child, item, marks));
        if (!item.length) append(item, { text: '' });
        items.push(item);
      }

      if (items.length)
        append(target, { list: node.tagName === 'OL' ? 'ordered' : 'bullet', items });

      return;
    }

    const quote = marks.quote || node.tagName === 'BLOCKQUOTE';
    const style = {
      bold: marks.bold || node.matches('b,strong:not([data-post-heading])'),
      italic: marks.italic || node.matches('i,em'),
      ...((marks.heading || node.matches('h3,[data-post-heading]')) && { heading: true }),
      ...(quote && { quote: true }),
    };
    if (node.tagName === 'BR') {
      append(target, { text: '\n', ...style });

      return;
    }

    const paragraph = node.matches('div,p,h3');
    const last = target[target.length - 1];
    if (paragraph && last && !('list' in last) && !!last.quote === quote)
      append(target, { text: '\n', ...(quote && { quote }) });
    // In an empty editable paragraph the sole BR holds the caret. Its block
    // boundaries already provide the line breaks around that paragraph.
    if (paragraph && node.childNodes.length === 1 && node.firstElementChild?.tagName === 'BR') {
      if (!last || 'list' in last) append(target, { text: '', ...style });
    } else node.childNodes.forEach((child) => visit(child, target, style));
    const next = node.nextSibling;
    if (
      paragraph &&
      next &&
      !(next instanceof Element && next.matches('div,p,h3,blockquote,ol,ul'))
    )
      append(target, { text: '\n', ...(quote && { quote }) });
  };

  editor?.childNodes.forEach((node) => visit(node, parts, { bold: false, italic: false }));

  return { content: JSON.stringify(parts), images, imageOrder, imageUrls, partCount, hasText };
}
