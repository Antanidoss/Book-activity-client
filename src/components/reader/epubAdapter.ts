import type { Book } from 'epubjs';
import JSZip from 'jszip';
import zipUtils from 'jszip/lib/utils.js';
import { sanitizeMarkup, sanitizeStylesheet } from './epubSanitize';

// WebKit can take a full frame per JSZip message. Yield between short batches instead.
let batchStart = performance.now();
zipUtils.delay = (callback, args, context) => {
  const run = () => callback.apply(context, args);
  if (performance.now() - batchStart < 8) queueMicrotask(run);
  else
    setTimeout(() => {
      batchStart = performance.now();
      run();
    }, 0);
};

export async function generateLocations(book: Book) {
  // Use EPUB.js's parser without its extra animation frame and timer per chapter.
  const { locations, spine } = book;
  if (typeof locations['parse'] !== 'function') {
    await locations.generate(1600);

    return;
  }

  const load = book.load.bind(book);
  const positions: string[] = [];
  for (let index = 0; ; index++) {
    const section = spine.get(index);
    if (!section) break;
    if (!section.linear) continue;
    const contents = await section.load(load);
    if (!book.spine) return;
    try {
      for (const cfi of locations['parse'](contents, section.cfiBase, 1600)) positions.push(cfi);
    } finally {
      section.unload();
    }
  }

  locations.load(JSON.stringify(positions));
}

// EPUB.js unpacks resources itself, so reject archives whose expanded size is unsafe first.
export async function validateArchive(data: ArrayBuffer): Promise<ArrayBuffer> {
  if (!data.byteLength || data.byteLength > 50 * 1024 * 1024) throw new Error('Invalid EPUB size');
  const zip = await JSZip.loadAsync(data);
  const entries = Object.values(zip.files);
  if (entries.length > 10000) throw new Error('Too many EPUB entries');
  let total = 0;
  for (const entry of entries) {
    if (entry.dir) continue;
    if (entry.unsafeOriginalName && entry.unsafeOriginalName !== entry.name)
      throw new Error('Invalid EPUB path');
    const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data
      ?.uncompressedSize;
    if (!Number.isSafeInteger(size) || size! < 0 || size! > 50 * 1024 * 1024)
      throw new Error('Invalid EPUB entry size');
    total += size!;
    if (total > 200 * 1024 * 1024) throw new Error('EPUB contents too large');
    await new Promise<void>((resolve, reject) => {
      let count = 0;
      const stream = (
        entry as unknown as { internalStream(type: string): JSZip.JSZipObject }
      ).internalStream('uint8array') as unknown as {
        on(event: string, callback: (...args: any[]) => void): void;
        pause(): void;
        resume(): void;
      };
      stream.on('data', (chunk: Uint8Array) => {
        count += chunk.length;
        if (count > size!) {
          stream.pause();
          reject(new Error('Invalid EPUB entry size'));
        }
      });
      stream.on('error', reject);
      stream.on('end', () =>
        count === size ? resolve() : reject(new Error('Invalid EPUB entry size')),
      );
      stream.resume();
    });
    if (/\.(?:xhtml|html|htm|xml|opf|ncx|svg|css)$/i.test(entry.name)) {
      if (size! > 10 * 1024 * 1024) throw new Error('EPUB text resource too large');
      const text = await entry.async('string');
      const cleaned = /\.css$/i.test(entry.name)
        ? sanitizeStylesheet(text)
        : sanitizeMarkup(
            text,
            /\.html?$/i.test(entry.name),
            /\.(?:html?|xhtml)$/i.test(entry.name),
          );
      zip.file(entry.name, cleaned);
    }
  }

  return zip.generateAsync({ type: 'arraybuffer' });
}

export function addLegacyMarkers(doc: Document, chapter: number, token: string): void {
  const body = Array.from(doc.getElementsByTagName('*')).find(
    (element) => element.localName === 'body',
  );
  if (!body) return;
  const nodes: Node[] = [];
  let text = '';
  let first: Node | null = null;
  const flush = () => {
    if (text.trim() && first) nodes.push(first);
    text = '';
    first = null;
  };

  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent ?? '';
      if (!first && node.textContent?.trim()) first = node;

      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = (node as Element).localName.toLowerCase();
    if (['script', 'style', 'iframe', 'object', 'svg', 'math', 'img'].includes(tag)) return;
    if (tag === 'br') {
      flush();

      return;
    }

    const block = [
      'p',
      'div',
      'section',
      'article',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'li',
      'blockquote',
      'pre',
    ].includes(tag);
    if (block) flush();
    Array.from(node.childNodes).forEach(visit);
    if (block) flush();
  };

  visit(body);
  flush();
  if (!nodes.length) {
    const image = Array.from(body.querySelectorAll('*')).find((el) =>
      ['img', 'svg'].includes(el.localName.toLowerCase()),
    );
    if (image) nodes.push(image);
  }

  nodes.forEach((node, index) => {
    const marker = doc.createElementNS('http://www.w3.org/1999/xhtml', 'span');
    marker.id = `reader-${token}-${chapter}-${index}`;
    marker.setAttribute('aria-hidden', 'true');
    node.parentNode?.insertBefore(marker, node);
  });
}

const csp =
  "default-src 'none'; img-src blob: data:; style-src 'unsafe-inline' blob: data:; font-src blob: data:; media-src blob: data:; script-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
export function protectChapter(output: string, readerStyles?: string): string {
  const normalized = output.replace(
    /^(<html\s+xmlns="http:\/\/www\.w3\.org\/1999\/xhtml")\s+xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/,
    '$1',
  );
  const doc = new DOMParser().parseFromString(normalized, 'application/xhtml+xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid EPUB chapter');
  const head = Array.from(doc.getElementsByTagName('*')).find(
    (element) => element.localName === 'head',
  );
  if (!head) throw new Error('Missing EPUB head');
  for (const element of Array.from(doc.getElementsByTagName('*'))) {
    if (
      element.localName.toLowerCase() === 'meta' &&
      element.getAttribute('http-equiv')?.toLowerCase() === 'refresh'
    )
      element.remove();
    if (element.localName.toLowerCase() === 'a') {
      const href = element.getAttribute('href') ?? '';
      // eslint-disable-next-line no-control-regex -- Control characters are intentionally filtered.
      if (/^[\s\u0000-\u001f]*(?:[a-z][a-z\d+.-]*:|\/|\\)/i.test(href))
        element.removeAttribute('href');
    }
  }

  const meta = doc.createElementNS('http://www.w3.org/1999/xhtml', 'meta');
  meta.setAttribute('http-equiv', 'Content-Security-Policy');
  meta.setAttribute('content', csp);
  head.prepend(meta);
  if (readerStyles) {
    // EPUB.js measures the chapter before its content hooks run.
    const style = doc.createElementNS('http://www.w3.org/1999/xhtml', 'style');
    style.setAttribute('data-reader-typography', '');
    style.textContent = readerStyles;
    head.append(style);
  }

  return new XMLSerializer()
    .serializeToString(doc)
    .replace(
      /\sdata-reader-resource-(src|poster|background|href|xlink-href)=/g,
      (_, name: string) => ` ${name === 'xlink-href' ? 'xlink:href' : name}=`,
    );
}
