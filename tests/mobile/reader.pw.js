import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

async function book() {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip');
  zip.file('META-INF/container.xml', '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  zip.file('OEBPS/book.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test</dc:identifier><dc:title>Test</dc:title><dc:language>ru</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('OEBPS/nav.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="a.xhtml">Chapter</a></li></ol></nav></body></html>');
  zip.file('OEBPS/a.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter</title></head><body><p>' + 'Текст книги для проверки отображения на мобильном экране. '.repeat(50) + '</p></body></html>');
  return zip.generateAsync({ type: 'nodebuffer' });
}

function pdf() {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Contents 4 0 R >>',
    '<< /Length 0 >>\nstream\n\nendstream',
  ];
  let data = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(data));
    data += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(data);
  data += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) data += `${String(offset).padStart(10, '0')} 00000 n \n`;
  return Buffer.from(data + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
}

async function fits(locator, width) {
  await expect.poll(async () => {
    const box = await locator.boundingBox();
    return box !== null && box.x >= -1 && box.x + box.width <= width + 1;
  }).toBe(true);
}

for (const format of ['epub', 'pdf']) for (const width of [320, 200]) test(`${format} reader controls fit at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 });
  const file = format === 'epub' ? await book() : pdf();
  await page.addInitScript(() => { localStorage.setItem('language', 'ru'); localStorage.setItem('reader-navigation-help', 'seen'); localStorage.setItem('reader-scroll', 'true'); });
  await page.route('**/user/getCurrentUser', route => route.fulfill({ json: { success: true, result: { id: 'user', userName: 'Reader', roles: [] } } }));
  await page.route('**/api/reader/book/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/notes')) return route.fulfill({ json: [] });
    if (path.endsWith('/position')) return route.fulfill({ json: { version: 'v1', fileName: `Очень длинное название книги.${format}`, position: null, positionVersion: 'v1' } });
    if (path.endsWith('/file')) return route.fulfill({ status: 200, contentType: format === 'epub' ? 'application/epub+zip' : 'application/pdf', body: file });
    return route.abort();
  });
  await page.goto('/reader/book');
  const content = format === 'epub' ? page.locator('.reader-epub-pages') : page.locator('.reader-pdf-pages');
  await expect(format === 'epub' ? content.locator('iframe').first() : content.locator('canvas').first()).toBeVisible();
  await content.tap({ position: { x: Math.floor(width / 2), y: 100 } });
  await expect(page.locator('.reader-header')).toBeVisible();
  await fits(page.locator('.reader-header'), width);
  for (const control of await page.locator('.reader-header a, .reader-header button, .reader-viewer-toolbar button, .reader-viewer-toolbar input, .reader-viewer-toolbar .ant-checkbox-wrapper, .reader-viewer-toolbar .ant-select, .reader-font-size').all()) await fits(control, width);
  if (width === 320) {
    if (format === 'epub') {
      await page.getByRole('combobox', { name: 'Глава' }).click();
      await page.locator('.ant-select-item-option').getByText('Chapter', { exact: true }).click();
    }
    await page.locator('.reader-open-notes').click();
    await expect(page.locator('#reader-notes')).toBeVisible();
    await fits(page.locator('#reader-notes'), width);
    await fits(page.locator('#reader-notes textarea'), width);
    await page.locator('.reader-notes-close').click();
    await expect(page.locator('#reader-notes')).toBeHidden();
  }
});
