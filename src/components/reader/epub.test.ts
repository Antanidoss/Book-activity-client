// @vitest-environment jsdom
import JSZip from 'jszip';
import { expect, test } from 'vitest';
import { readEpub } from './epub';

async function book(href = 'chapter.xhtml') {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>');
  zip.file('OPS/book.opf', `<package><manifest><item id="one" href="${href}"/></manifest><spine><itemref idref="one"/></spine></package>`);
  zip.file('OPS/chapter.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Title</h1><p>Hello <em>world</em><script>danger()</script><img src="https://example.invalid/tracker"/></p></body></html>');
  return zip.generateAsync({ type: 'arraybuffer' });
}
test('reads chapter text without scripts or external images', async () => {
  expect(await readEpub(await book())).toMatchObject([{ title: 'Title', paragraphs: ['Title', 'Hello world'], images: [] }]);
});
test('rejects external chapter locations', async () => {
  await expect(readEpub(await book('https://example.invalid/chapter'))).rejects.toThrow();
});

test('renders only supported embedded raster images and ignores external resources', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="OPS/book.opf"/></container>');
  zip.file('OPS/book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('OPS/a.xhtml', '<html><body><p>Text</p><img src="images/cover.png" alt="Cover"/><img src="https://example.invalid/tracker"/><img src="images/evil.svg"/></body></html>');
  zip.file('OPS/images/cover.png', new Uint8Array([137,80,78,71,13,10,26,10,1]));
  zip.file('OPS/images/evil.svg', '<svg onload="evil()"/>');
  const chapters = await readEpub(await zip.generateAsync({ type: 'arraybuffer' }));
  expect(chapters[0].paragraphs).toEqual(['Text']);
  expect(chapters[0].images).toHaveLength(1);
  expect(chapters[0].images[0]).toMatchObject({ paragraph: 0, alt: 'Cover' });
  expect(chapters[0].images[0].src).toMatch(/^data:image\/png;base64,/);
});

test('preserves emphasis while treating markup and scripts as text-safe data', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html><body><p>Read <strong>bold <em>both</em></strong> text<script>bad()</script></p></body></html>');
  const [chapter] = await readEpub(await zip.generateAsync({ type: 'arraybuffer' }));
  expect(chapter.paragraphs).toEqual(['Read bold both text']);
  expect(chapter.runs[0]).toContainEqual({ text: 'both', bold: true, italic: true });
});

test('does not decompress an embedded image exceeding the size limit', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html><body><p>Readable text</p><img src="large.png"/></body></html>');
  const bytes = new Uint8Array(5 * 1024 * 1024 + 1);
  bytes.set([137,80,78,71,13,10,26,10]);
  zip.file('large.png', bytes);
  const [chapter] = await readEpub(await zip.generateAsync({ type: 'arraybuffer' }));
  expect(chapter.paragraphs).toEqual(['Readable text']);
  expect(chapter.images).toEqual([]);
});

test('rejects a chapter with a forged uncompressed size', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html><body><p>' + 'a'.repeat(50000) + '</p></body></html>');
  const data = new Uint8Array(await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }));
  const name = new TextEncoder().encode('a.xhtml');
  let changed = false;
  for (let i = 0; i < data.length - 46; i++) {
    if (data[i] === 0x50 && data[i+1] === 0x4b && data[i+2] === 1 && data[i+3] === 2 && name.every((byte, j) => data[i+46+j] === byte)) {
      new DataView(data.buffer).setUint32(i + 24, 1, true); changed = true; break;
    }
  }
  expect(changed).toBe(true);
  await expect(readEpub(data.buffer)).rejects.toThrow();
});

test('uses the EPUB navigation labels for chapters', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="OPS/book.opf"/></container>');
  zip.file('OPS/book.opf', '<package><manifest><item id="a" href="a.xhtml"/><item id="nav" href="nav.xhtml" properties="nav"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('OPS/nav.xhtml', '<html xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="a.xhtml#start">A proper title</a></li></ol></nav></body></html>');
  zip.file('OPS/a.xhtml', '<html><body><p>The text</p></body></html>');
  expect((await readEpub(await zip.generateAsync({type:'arraybuffer'})))[0].title).toBe('A proper title');
});

test('keeps text position indexes when adding an image', async () => {
  async function parse(image: boolean) {
    const zip = new JSZip();
    zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
    zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
    zip.file('a.xhtml', `<html><body><p>First</p>${image ? '<img src="cover.png"/>' : ''}<p>Second</p></body></html>`);
    if (image) zip.file('cover.png', new Uint8Array([137,80,78,71,13,10,26,10,1]));
    return (await readEpub(await zip.generateAsync({type:'arraybuffer'})))[0];
  }
  expect((await parse(true)).paragraphs).toEqual((await parse(false)).paragraphs);
});

test('preserves SVG drawings while removing scripts and external references', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Drawing</p><img src="chart.svg" alt="Chart"/></body></html>');
  zip.file('chart.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="evil()"><script>evil()</script><rect width="10" height="10" fill="red"/><image href="https://example.invalid/tracker"/></svg>');
  const [chapter] = await readEpub(await zip.generateAsync({type:'arraybuffer'}));
  expect(chapter.images).toHaveLength(1);
  expect(chapter.images[0].src).toMatch(/^data:image\/svg\+xml;base64,/);
  const decoded = atob(chapter.images[0].src.split(',')[1]);
  expect(decoded).toContain('rect');
  expect(decoded).not.toMatch(/script|onload|https:/i);
});

test('renders inline SVG without changing existing paragraph positions', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html xmlns:svg="http://www.w3.org/2000/svg"><body><p>Before</p><svg:svg viewBox="0 0 5 5"><svg:circle cx="2" cy="2" r="1"/></svg:svg><p>After</p></body></html>');
  const [chapter] = await readEpub(await zip.generateAsync({type:'arraybuffer'}));
  expect(chapter.paragraphs).toEqual(['Before', 'After']);
  expect(chapter.images).toHaveLength(1);
  expect(chapter.images[0].src).toMatch(/^data:image\/svg\+xml;base64,/);
});

test('applies safe book styles without allowing network or page overlays', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="OPS/book.opf"/></container>');
  zip.file('OPS/book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('OPS/a.xhtml', '<html><head><link rel="stylesheet" href="book.css"/></head><body><p class="important" style="font-weight: bold; position: fixed">A <span>passage</span></p></body></html>');
  zip.file('OPS/book.css', '.important { color: #123456; text-align: center; background-image: url(https://example.invalid/x) } span { font-style: italic }');
  const [chapter] = await readEpub(await zip.generateAsync({type:'arraybuffer'}));
  expect(chapter.paragraphStyles[0]).toMatchObject({ color: '#123456', textAlign: 'center', fontWeight: 'bold' });
  expect(chapter.paragraphStyles[0]).not.toHaveProperty('position');
  expect(chapter.paragraphStyles[0]).not.toHaveProperty('backgroundImage');
  expect(chapter.runs[0].find(run => run.text === 'passage')?.style).toMatchObject({ fontStyle: 'italic' });
});

test('renders a local raster image referenced by an SVG cover', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="OPS/book.opf"/></container>');
  zip.file('OPS/book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('OPS/a.xhtml', '<html><body><p>Cover</p><img src="img/cover.svg" alt="Cover"/></body></html>');
  zip.file('OPS/img/cover.svg', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="cover.png" width="10" height="10"/></svg>');
  zip.file('OPS/img/cover.png', new Uint8Array([137,80,78,71,13,10,26,10,1]));
  const [chapter] = await readEpub(await zip.generateAsync({type:'arraybuffer'}));
  expect(chapter.images).toHaveLength(1);
  expect(chapter.images[0].src).toMatch(/^data:image\/svg\+xml;base64,/);
  expect(atob(chapter.images[0].src.split(',')[1])).toContain('data:image/png;base64,');
});

test('keeps saved paragraph indexes unchanged when applying book styles', async () => {
  async function make(styled: boolean) {
    const zip = new JSZip();
    zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
    zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
    zip.file('a.xhtml', `<html><head>${styled ? '<style>p { text-align: center; color: red }</style>' : ''}</head><body><p>First</p><p>Second</p></body></html>`);
    return (await readEpub(await zip.generateAsync({type:'arraybuffer'})))[0];
  }
  expect((await make(true)).paragraphs).toEqual((await make(false)).paragraphs);
});

test('respects CSS specificity and important declarations', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html><head><style>#special { color: red; } p { color: blue; text-align: center !important; }</style></head><body><p id="special" style="text-align: right">A passage</p></body></html>');
  const [chapter] = await readEpub(await zip.generateAsync({type:'arraybuffer'}));
  expect(chapter.paragraphStyles[0]).toMatchObject({color:'red', textAlign:'center'});
});

test('rejects oversized EPUB archives before parsing', async () => {
  await expect(readEpub(new ArrayBuffer(50 * 1024 * 1024 + 1))).rejects.toThrow('Invalid EPUB size');
});
