// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import JSZip from 'jszip';
import ePub from 'epubjs';
import { advanceSessionGeneration } from '../../session';
import {
  addLegacyMarkers,
  generateLocations,
  protectChapter,
  validateArchive,
} from './epubAdapter';

// EPUB.js captures requestAnimationFrame when the module loads.
const frame = vi.hoisted(() => vi.spyOn(window, 'requestAnimationFrame'));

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
