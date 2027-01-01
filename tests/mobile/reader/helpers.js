import { expect } from '@playwright/test';
import JSZip from 'jszip';

export async function book(repeats = 50, paragraphStyle = '', direction = 'ltr') {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip');
  zip.file(
    'META-INF/container.xml',
    '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  );
  zip.file(
    'OEBPS/book.opf',
    `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test</dc:identifier><dc:title>Test</dc:title><dc:language>ru</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine page-progression-direction="${direction}"><itemref idref="a"/><itemref idref="b"/></spine></package>`,
  );
  zip.file(
    'OEBPS/nav.xhtml',
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="a.xhtml">Chapter</a></li><li><a href="b.xhtml">Second chapter</a></li></ol></nav></body></html>',
  );
  zip.file(
    'OEBPS/a.xhtml',
    `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter</title></head><body><p style="${paragraphStyle}">` +
      'Текст книги для проверки отображения на мобильном экране. '.repeat(repeats) +
      '</p></body></html>',
  );
  zip.file(
    'OEBPS/b.xhtml',
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Second</title></head><body><p>Second chapter text</p></body></html>',
  );

  return zip.generateAsync({ type: 'nodebuffer' });
}

export function pdf(
  withOutline = false,
  width = 400,
  content = 'BT /F1 20 Tf 40 520 Td (A selected passage in this book) Tj ET',
  pageCount = 2,
) {
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R ${withOutline ? '/Outlines 8 0 R' : ''} >>`,
    '', // Page tree, filled in once the page object numbers are known.
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} 600] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  if (withOutline)
    objects.push(
      '<< /Type /Outlines /First 9 0 R /Last 9 0 R /Count 2 >>',
      '<< /Title (Introduction to design patterns and object oriented programming in C# and .NET Core) /Parent 8 0 R /First 10 0 R /Last 10 0 R /Count 1 /Dest [3 0 R /Fit] >>',
      '<< /Title (ExampleProjectWithAnExceptionallyLongUnbrokenChapterName) /Parent 9 0 R /Dest [6 0 R /Fit] >>',
    );
  const pages = [3, 6].slice(0, pageCount);
  while (pages.length < pageCount) {
    objects.push(objects[5]);
    pages.push(objects.length);
  }

  const kids = pages.map((id) => id + ' 0 R').join(' ');
  objects[1] = `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`;
  let data = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(data));
    data += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(data);
  data += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) data += `${String(offset).padStart(10, '0')} 00000 n \n`;

  return Buffer.from(
    data + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`,
  );
}

export async function fits(locator, width) {
  await expect
    .poll(async () => {
      const box = await locator.boundingBox();

      return box !== null && box.x >= -1 && box.x + box.width <= width + 1;
    })
    .toBe(true);
}

export async function openReader(page, format, scroll, options = {}) {
  await page.route('**/api/reader/timer', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/reader/timer/activity/book?*', (route) =>
    route.fulfill({ status: 204 }),
  );
  await page.addInitScript(
    ({ scroll, firstVisit }) => {
      localStorage.setItem('language', 'ru');
      if (!firstVisit) localStorage.setItem('reader-tour:user', 'seen');
      if (scroll !== undefined) localStorage.setItem('reader-scroll', String(scroll));
    },
    { scroll, firstVisit: options.firstVisit },
  );
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'user', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/api/reader/book/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/notes')) return route.fulfill({ json: [] });
    if (path.endsWith('/position'))
      return route.fulfill({
        json: {
          version: 'v1',
          fileName: `1156-sprosi-mamu.${format}`,
          bookTitle:
            'Спроси маму. Как общаться с клиентами и подтвердить правоту своей бизнес-идеи',
          position: options.position ?? null,
          positionVersion: 'v1',
        },
      });
    if (path.endsWith('/file'))
      return route.fulfill({
        status: 200,
        contentType: 'application/octet-stream',
        body: (await options.file) ?? (format === 'epub' ? await book() : pdf()),
      });

    return route.abort();
  });
  await page.goto('/reader/book');
}

export async function expectRenderedPage(page, format, number) {
  if (format === 'pdf') {
    // A newly mounted canvas is visible before PDF.js paints the text.
    const canvas = page.locator(`[data-reader-page="${number}"] canvas`);
    await expect
      .poll(() =>
        canvas.evaluate((el) => {
          if (!el.width || !el.height) return false;
          const pixels = el.getContext('2d').getImageData(0, 0, el.width, el.height).data;

          return pixels.some((red, i) => i % 4 === 0 && red < 100 && pixels[i + 3] === 255);
        }),
      )
      .toBe(true);

    return;
  }

  const offset = () => page.locator('.epub-container').evaluate((el) => el.scrollLeft);
  if (number === 1) await expect.poll(offset).toBe(0);
  else await expect.poll(offset).toBeGreaterThan(0);
}
