// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import JSZip from 'jszip';
import ePub from 'epubjs';
import { fb2ToEpub } from './fb2';
import { advanceSessionGeneration } from '../../session';
import {
  addLegacyMarkers,
  generateLocations,
  protectChapter,
  validateArchive,
} from './epubAdapter';

// EPUB.js captures requestAnimationFrame when the module loads.
const frame = vi.hoisted(() => vi.spyOn(window, 'requestAnimationFrame'));

test('reads FB2 with a local image, a footnote and a stable quote location', async () => {
  const source = new TextEncoder()
    .encode(`<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"
    xmlns:l="http://www.w3.org/1999/xlink">
    <description><title-info><book-title>Metadata</book-title></title-info></description>
    <body><section><title><p>Глава &amp; первая</p></title>
      <p onclick="bad()">Текст <emphasis>книги</emphasis> <a l:href="#note">1</a></p>
      <image l:href="#picture"/><image l:href="https://invalid.example/photo"/>
      <p><a l:href="https://invalid.example">Link</a>&lt;script&gt;</p><script>bad()</script>
      <section><title><p>Вложенная глава</p></title><p>Продолжение</p></section>
    </section></body>
    <body name="notes"><section id="note"><title><p>1</p></title><p>Сноска</p></section></body>
    <binary id="picture" content-type="image/png">iVBORw0KGgo=</binary>
    <binary id="cover" content-type="image/png">wrong</binary>
  </FictionBook>`).buffer;
  const open = async () => {
    const book = ePub(await fb2ToEpub(source), { replacements: 'blobUrl' });
    await book.opened;
    book.spine.hooks.content.register((doc: Document, section: { index: number }) =>
      addLegacyMarkers(doc, section.index, 'fb2'),
    );

    return book;
  };

  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() }),
  );
  let book = await open();
  try {
    const { toc } = await book.loaded.navigation;
    expect(toc.map((item) => item.label)).toEqual(['Глава & первая', '1']);
    await generateLocations(book, 'fb2');
    expect(book.locations.cfiFromPercentage(0)).toMatch(/^epubcfi\(/);
    const section = book.spine.get(0);
    await section.load(book.load.bind(book));
    const doc = section.document;
    const nested = toc[0].subitems![0];
    expect(nested.label).toBe('Вложенная глава');
    expect(doc.getElementById(nested.href.split('#')[1])?.textContent).toContain('Продолжение');
    const output = protectChapter(await section.render(book.load.bind(book)));
    expect(output).toContain('src="blob:test"');
    expect(output).not.toMatch(/invalid.example|onclick|<script|Metadata/);
    const link = doc.querySelector('a')!.getAttribute('href')!;
    const note = book.spine.get(link);
    await note.load(book.load.bind(book));
    expect(note.document.getElementById(link.split('#')[1])?.textContent).toContain('Сноска');
    const range = doc.createRange();
    range.selectNodeContents(doc.querySelector('em')!.lastChild!);
    const cfi = section.cfiFromRange(range);
    book.destroy();
    book = await open();
    expect((await book.getRange(cfi)).toString()).toBe('книги');
  } finally {
    book.destroy();
    vi.unstubAllGlobals();
  }
});

test('decodes a Windows-1251 FB2 declared by the XML header', async () => {
  const source = `<?xml version="1.0" encoding="windows-1251"?><FictionBook><body><section><p>\xcf\xf0\xe8\xe2\xe5\xf2</p></section></body></FictionBook>`;
  const zip = await JSZip.loadAsync(
    await fb2ToEpub(Uint8Array.from(source, (c) => c.charCodeAt(0)).buffer),
  );
  expect(await zip.file('c0.xhtml')!.async('string')).toContain('Привет');
});

test.each(['<html/>', '<FictionBook/>', '<!DOCTYPE FictionBook><FictionBook/>'])(
  'rejects invalid FB2 content %s',
  async (xml) => {
    await expect(fb2ToEpub(new TextEncoder().encode(xml).buffer)).rejects.toThrow();
  },
);

test.each(['a.xhtml', 'a.html'])(
  'opens EPUB chapter %s and maps a legacy paragraph to a resolvable CFI',
  async (chapterName) => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() }),
    );
    const zip = new JSZip();
    zip.file('mimetype', 'application/epub+zip');
    zip.file(
      'META-INF/container.xml',
      '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    );
    zip.file(
      'OEBPS/book.opf',
      '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test</dc:identifier><dc:title>Test book</dc:title><dc:language>en</dc:language></metadata><manifest><item id="a" href="a.html" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="book.css" media-type="text/css"/><item id="img" href="image.png" media-type="image/png"/></manifest><spine><itemref idref="a"/></spine></package>'.replaceAll(
        'a.html',
        chapterName,
      ),
    );
    zip.file(
      'OEBPS/nav.xhtml',
      '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="a.html">Chapter</a></li></ol></nav></body></html>'.replaceAll(
        'a.html',
        chapterName,
      ),
    );
    zip.file(
      'OEBPS/' + chapterName,
      '<html xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"></meta><title>Chapter</title><link rel="stylesheet" href="book.css"/></head><body><h1>Heading</h1><p>First</p><p>Second</p><img src="image.png"/></body></html>',
    );
    zip.file('OEBPS/book.css', 'p { color: red }');
    zip.file('OEBPS/image.png', new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));
    const data = await zip.generateAsync({ type: 'arraybuffer' });
    const safe = await validateArchive(data);
    const book = ePub(safe, { replacements: 'blobUrl' });
    try {
      await book.opened;
      book.spine.hooks.content.register((doc: Document, section: { index: number }) =>
        addLegacyMarkers(doc, section.index, 'file'),
      );
      const expected = await book.locations.generate(1600);
      book.locations.load('[]');
      frame.mockClear();
      await generateLocations(book, chapterName);
      expect(JSON.parse(book.locations.save())).toEqual(expected);
      expect(book.locations.cfiFromPercentage(0)).toMatch(/^epubcfi\(/);
      expect(frame).not.toHaveBeenCalled();
      book.locations.load('[]');
      const load = vi.spyOn(book, 'load');
      await generateLocations(book, chapterName);
      expect(load).not.toHaveBeenCalled();
      expect(JSON.parse(book.locations.save())).toEqual(expected);
      advanceSessionGeneration();
      await generateLocations(book, chapterName);
      expect(load).toHaveBeenCalledOnce();
      const section = book.spine.get(0);
      await section.load(book.load.bind(book));
      const doc = section.document;
      book.locations.load('[]');
      await generateLocations(book, chapterName + '-new-version');
      expect(section.document).toBe(doc);
      expect(JSON.parse(book.locations.save())).toEqual(expected);
      const marker = section.document.getElementById('reader-file-0-2');
      expect(marker?.nextSibling?.textContent).toBe('Second');
      const cfi = section.cfiFromElement(marker!);
      expect(cfi).toMatch(/^epubcfi\(/);
      expect((await book.getRange(cfi)).startContainer).toBeTruthy();
      const protectedOutput = protectChapter(await section.render(book.load.bind(book)));
      expect(protectedOutput).toContain('Content-Security-Policy');
      expect(protectedOutput).toContain('href="blob:test"');
      expect(protectedOutput).toContain('src="blob:test"');
    } finally {
      book.destroy();
      vi.unstubAllGlobals();
    }
  },
  15000,
);
