// @vitest-environment jsdom
import { expect, test } from 'vitest';
import JSZip from 'jszip';
import { addLegacyMarkers, protectChapter, validateArchive } from './epubAdapter';

test('rejects paths that escape the EPUB archive', async () => {
  const zip = new JSZip();
  zip.file('../outside.xhtml', 'x');
  await expect(validateArchive(await zip.generateAsync({ type: 'arraybuffer' }))).rejects.toThrow(
    'Invalid EPUB path',
  );
});

test('sanitizes multibyte text and preserves compressed binary resources', async () => {
  const zip = new JSZip();
  const text = 'Книга 📘'.repeat(5000);
  const image = new Uint8Array(100000).fill(42);
  zip.file(
    'chapter.xhtml',
    `<html><head/><body><p>${text}</p><script>evil()</script></body></html>`,
  );
  zip.file('image.png', image);
  const safe = await validateArchive(
    await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }),
  );
  const cleaned = await JSZip.loadAsync(safe);
  const chapter = await cleaned.file('chapter.xhtml')!.async('string');
  expect(chapter).toContain(text);
  expect(chapter).not.toContain('evil');
  expect(safe.byteLength).toBeLessThan(image.length);
  expect(await cleaned.file('image.png')!.async('uint8array')).toEqual(image);
});

test('rejects compressed text exceeding its declared expanded size before sanitizing it', async () => {
  const zip = new JSZip();
  zip.file('chapter.xhtml', 'x'.repeat(20000));
  const data = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  const view = new DataView(data);
  const directory = view.getUint32(data.byteLength - 6, true);
  view.setUint32(directory + 24, 1, true);
  await expect(validateArchive(data)).rejects.toThrow('Invalid EPUB entry size');
});
test('removes remote resources and active content before EPUB.js parses the archive', async () => {
  const zip = new JSZip();
  zip.file(
    'chapter.xhtml',
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><style>@import "https://evil.test/a.css"; p {background:url(https://evil.test/x);color:red} @font-face {font-family:Book;src:url(../font.woff2)}</style></head><body><script>evil()</script><img src="https://evil.test/i"/><img src="image.png"/><a href="&#x68;ttps://evil.test">bad</a><p style="background:url(https://evil.test/x);color:blue">text</p></body></html>',
  );
  zip.file(
    'book.css',
    '@import "other.css"; @import "https://evil.test/a.css"; p{background:url(https://evil.test/a);color:red} @font-face{font-family:Book;src:url(font.woff2)}',
  );
  zip.file(
    'art.svg',
    '<svg xmlns="http://www.w3.org/2000/svg"><defs><path id="p" d="M0 0"/></defs><use href="#p"/></svg>',
  );
  const cleaned = await JSZip.loadAsync(
    await validateArchive(await zip.generateAsync({ type: 'arraybuffer' })),
  );
  const chapter = await cleaned.file('chapter.xhtml')!.async('string');
  const css = await cleaned.file('book.css')!.async('string');
  expect(chapter).not.toMatch(/evil\.test|<script|evil\(\)/);
  expect(chapter).toContain('data-reader-resource-src="image.png"');
  expect(chapter).toContain('font.woff2');
  expect(protectChapter(chapter)).toContain('src="image.png"');
  expect(protectChapter(chapter)).not.toContain('data-reader-resource-src');
  expect(css).not.toContain('evil.test');
  expect(css).toContain('font.woff2');
  expect(css).toContain('other.css');
  expect(await cleaned.file('art.svg')!.async('string')).toContain('href="#p"');
});
test('removes escaped CSS URLs, external SVG links and browser navigation', async () => {
  const zip = new JSZip();
  zip.file(
    'a.xhtml',
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:xlink="http://www.w3.org/1999/xlink"><head><base href="https://evil.test/"/><meta http-equiv="refresh" content="0;url=https://evil.test"/><style>p{background:u\\72l(https://evil.test/a);color:green}</style></head><body><svg xmlns="http://www.w3.org/2000/svg"><image xlink:href="https://evil.test/x"/></svg><img srcset="https://evil.test/a 2x" src="picture.png"/></body></html>',
  );
  const cleaned = await JSZip.loadAsync(
    await validateArchive(await zip.generateAsync({ type: 'arraybuffer' })),
  );
  const chapter = await cleaned.file('a.xhtml')!.async('string');
  expect(chapter).not.toMatch(/evil\.test|srcset|<base|http-equiv="refresh"/);
  expect(chapter).toContain('data-reader-resource-src="picture.png"');
  expect(chapter).toContain('color:green');
});
test('places old paragraph markers before text through nested blocks and breaks', () => {
  const doc = new DOMParser().parseFromString(
    '<html xmlns="http://www.w3.org/1999/xhtml"><head/><body><p>one<br/>two</p><div><p><b>three</b></p></div></body></html>',
    'application/xhtml+xml',
  );
  addLegacyMarkers(doc, 2, 'abc');
  expect(doc.getElementById('reader-abc-2-0')?.nextSibling?.textContent).toBe('one');
  expect(doc.getElementById('reader-abc-2-1')?.nextSibling?.textContent).toBe('two');
  expect(doc.getElementById('reader-abc-2-2')?.nextSibling?.textContent).toBe('three');
});
test('installs CSP as first head element and strips external anchors and refresh', () => {
  const result = protectChapter(
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><meta http-equiv="refresh" content="0;url=https://evil.test"/></head><body><a href="https://evil.test">bad</a><a href="#inside">inside</a></body></html>',
  );
  const doc = new DOMParser().parseFromString(result, 'application/xhtml+xml');
  expect(doc.querySelector('head')?.firstElementChild?.getAttribute('http-equiv')).toBe(
    'Content-Security-Policy',
  );
  expect(doc.querySelector('head')?.firstElementChild?.getAttribute('content')).toContain(
    "connect-src 'none'",
  );
  expect(doc.querySelector('a')?.hasAttribute('href')).toBe(false);
  expect(doc.querySelectorAll('a')[1].getAttribute('href')).toBe('#inside');
  expect(doc.querySelectorAll('meta')).toHaveLength(1);
});

test('accepts XHTML chapters with an html extension and preserves sanitization', async () => {
  const zip = new JSZip();
  zip.file(
    'chapter.html',
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"></meta><link rel="stylesheet" href="book.css"></link></head><body><p>Readable</p><script>evil()</script><img src="https://evil.test/a"/></body></html>',
  );
  const cleaned = await JSZip.loadAsync(
    await validateArchive(await zip.generateAsync({ type: 'arraybuffer' })),
  );
  const chapter = await cleaned.file('chapter.html')!.async('string');
  expect(chapter).toContain('Readable');
  expect(chapter).not.toMatch(/evil|<script/);
  expect(protectChapter(chapter)).toContain('Content-Security-Policy');
});
