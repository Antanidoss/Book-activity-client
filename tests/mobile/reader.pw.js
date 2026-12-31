import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

async function book(repeats = 50, paragraphStyle = '', direction = 'ltr') {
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

function pdf(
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

async function fits(locator, width) {
  await expect
    .poll(async () => {
      const box = await locator.boundingBox();

      return box !== null && box.x >= -1 && box.x + box.width <= width + 1;
    })
    .toBe(true);
}

async function openReader(page, format, scroll, options = {}) {
  await page.route('**/api/reader/timer', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/reader/timer/activity/book?*', (route) =>
    route.fulfill({ status: 204 }),
  );
  const file = format === 'epub' ? await book() : pdf();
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
        body: (await options.file) ?? file,
      });

    return route.abort();
  });
  await page.goto('/reader/book');
}

test('opens an FB2 book and renders its first chapter on mobile', async ({ page }) => {
  const file = Buffer.from(`<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0">
    <body><section><title><p>Глава первая</p></title>
    <p>Текст <emphasis>книги</emphasis></p></section></body></FictionBook>`);
  await openReader(page, 'FB2', false, { file });
  await expect(page.locator('[data-opened=true]')).toBeVisible();
  const chapter = page.frameLocator('.reader-epub-pages iframe').first();
  await expect(chapter.getByText('Глава первая')).toBeVisible();
  await expect(chapter.locator('em')).toHaveText('книги');
});

test('reader tour shows the controls once and restores the mobile reading view', async ({
  page,
}) => {
  await openReader(page, 'epub', false, { firstVisit: true });
  const tour = page.getByRole('dialog', { name: 'Знакомство с читалкой' });
  await expect(tour.getByText(/Коснитесь центра экрана/)).toBeVisible();
  await expect(tour.getByRole('button', { name: 'Далее' })).toBeFocused();
  const targets = [
    '.reader-header',
    '.reader-settings-button',
    '.reader-open-notes',
    '.reader-progress',
  ];
  for (const [i, selector] of targets.entries()) {
    await expect(tour.getByText('Шаг ' + (i + 1) + ' из 4')).toBeVisible();
    const card = tour.locator('section');
    await expect(card).toBeInViewport({ ratio: 1 });
    const target = page.locator(selector);
    await expect(target).toBeInViewport({ ratio: 1 });
    const box = await target.boundingBox();
    const panel = await card.boundingBox();
    expect(panel.y >= box.y + box.height || panel.y + panel.height <= box.y).toBeTruthy();
    if (i < 3) await tour.getByRole('button', { name: 'Далее' }).tap();
  }

  await tour.getByRole('button', { name: 'Готово' }).tap();
  await expect(tour).toHaveCount(0);
  await expect(page.locator('.reader-header')).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-opened=true]')).toBeVisible();
  await expect(tour).toHaveCount(0);
});

test('reader tour does not suggest an absent slider in a single-page PDF', async ({ page }) => {
  await openReader(page, 'pdf', true, { firstVisit: true, file: pdf(false, 400, undefined, 1) });
  const tour = page.getByRole('dialog', { name: 'Знакомство с читалкой' });
  await expect(tour).toBeVisible();
  await expect(page.locator('.reader-progress')).toHaveCount(0);
  for (let i = 0; i < 3; i++) await tour.getByRole('button', { name: 'Далее' }).tap();
  await expect(tour.getByText('Шаг 4 из 4')).toBeVisible();
  await expect(tour).not.toContainText('ползунок');
  await tour.getByRole('button', { name: 'Готово' }).tap();
  await expect(tour).toHaveCount(0);
});

test('a position conflict offers one choice without a generic error on mobile', async ({
  page,
}) => {
  await openReader(page, 'pdf', false, { position: 'page:1' });
  await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
  await page.route('**/api/reader/book/position', (route) =>
    route.request().method() === 'PUT' ? route.fulfill({ status: 409 }) : route.fallback(),
  );
  await page.touchscreen.tap(310, 350);
  const notice = page.getByRole('alert');
  await expect(notice).toBeVisible();
  expect(await page.getByText('Что-то пошло не так. Попробуйте ещё раз.').count()).toBe(0);
  await fits(notice, 320);
  await fits(notice.getByRole('button', { name: 'С этого устройства · стр. 2' }), 320);
  await notice.getByRole('button', { name: 'Из аккаунта' }).tap();
  await expect(notice).toBeHidden();
  expect(await page.evaluate(() => sessionStorage.getItem('reader-position:book'))).toBeNull();
});

test.describe('desktop reader', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1440, height: 800 } });

  test('reader tour handles arrows and Escape without turning PDF pages', async ({ page }) => {
    await openReader(page, 'pdf', true, { firstVisit: true });
    const tour = page.getByRole('dialog', { name: 'Знакомство с читалкой' });
    await expect(tour.getByText(/← и →/)).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(tour.getByText(/масштаб/)).toBeVisible();
    await tour.dispatchEvent('wheel', { ctrlKey: true, deltaY: 100 });
    expect(await page.evaluate(() => localStorage.getItem('reader-pdf-scale'))).toBeNull();
    await page.keyboard.press('ArrowLeft');
    await expect(tour.getByText('Шаг 1 из 4')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tour).toHaveCount(0);
    await expect(page.locator('[data-reader-turn=previous]')).toBeDisabled();
    await page.reload();
    await expect(page.locator('[data-opened=true]')).toBeVisible();
    await expect(tour).toHaveCount(0);
  });

  test('restoring a local PDF position saves the selected page once', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript(() => {
      localStorage.setItem(
        'reader-position:book',
        JSON.stringify({ position: 'page:2', fraction: 1, fileVersion: 'v1' }),
      );
    });
    await openReader(page, 'pdf', false, { position: 'page:1' });
    const writes = [];
    await page.route('**/api/reader/book/position', async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback();
      writes.push(route.request().postDataJSON().position);
      await expect(page.locator('[data-reader-turn=next]')).toBeDisabled();

      return route.fulfill({ json: { positionVersion: 'saved' } });
    });
    const notice = page.getByRole('alert');
    await expect(notice).toBeVisible();
    await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
    expect(await page.getByText('Что-то пошло не так. Попробуйте ещё раз.').count()).toBe(0);
    await notice.getByRole('button', { name: 'С этого устройства · стр. 2' }).click();
    await expect(notice).toBeHidden();
    await expect(page.locator('[data-reader-turn=next]')).toBeDisabled();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('reader-position:book')))
      .toBeNull();
    expect(writes).toEqual(['page:2']);
  });

  test('returns to the same page in the middle of an EPUB after toggling scroll', async ({
    page,
  }) => {
    const position = 'epubcfi(/6/2!/4/2/1:17600)';
    await openReader(page, 'epub', false, { file: book(1000), position });
    const container = page.locator('.epub-container');
    const offset = () => container.evaluate((el) => el.scrollLeft);
    await expect.poll(offset).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Настройки чтения' }).click();
    const scroll = page.getByRole('checkbox', { name: 'Прокрутка страниц' });
    const start = await offset();
    await scroll.check();
    await expect.poll(() => container.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await scroll.uncheck();
    await page.getByRole('button', { name: 'Закрыть' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect.poll(offset).toBe(start);
    await expect(page.locator('.reader-epub-pages iframe').first()).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('reader-position:book'))).toBeNull();
  });

  test('keeps a slow mouse selection on the intended line in paginated EPUB', async ({ page }) => {
    await openReader(page, 'epub', false, {
      file: book(3, 'font: 16px/20px monospace; width: 58ch'),
    });
    const paragraph = page.locator('.epub-container iframe').first().contentFrame().locator('p');
    await expect(paragraph).toBeVisible();
    const box = await paragraph.boundingBox();
    const x = (column) => box.x + (box.width * column) / 58;
    const selected = () => paragraph.evaluate((p) => p.ownerDocument.getSelection().toString());
    // Playwright's drag detection waits for a script timer blocked by the EPUB sandbox.
    const session = await page.context().newCDPSession(page);
    const drag = (column, y) =>
      session.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        button: 'left',
        buttons: 1,
        x: x(column),
        y: box.y + y,
      });
    await page.mouse.move(x(6), box.y + 22);
    await page.mouse.down();
    await drag(7, 18);
    expect(await selected()).toBe('к');
    await drag(11, 19);
    expect(await selected()).toBe('книги');
    await drag(0, 20);
    expect(await selected()).toBe('Текст ');
    await drag(0, 10);
    expect(await selected()).toMatch(/^Текст книги .*экране\. Текст $/);
    await drag(11, 50);
    expect(await selected()).toMatch(/^книги .*экране\. Текст книги$/);
    await page.mouse.up();
    await expect(page.locator('.reader-selection')).toBeVisible();
    await paragraph.dblclick({ position: { x: 10, y: 10 } });
    expect((await selected()).trim()).toBe('Текст');
    await expect(page.locator('.reader-selection')).toBeVisible();
    await page.mouse.click(x(2), box.y + 10);
    expect(await selected()).toBe('');
    await expect(page.locator('.reader-selection')).toBeHidden();
  });

  test('dragging down across EPUB paragraphs never selects the page before them', async ({
    page,
  }) => {
    const archive = await JSZip.loadAsync(await book(40));
    const chapter = await archive.file('OEBPS/a.xhtml').async('string');
    archive.file(
      'OEBPS/a.xhtml',
      chapter.replace(
        '</body>',
        '<div style="break-before:column"><h3>Above</h3><p>First</p><p>Second</p><p>Third</p>' +
          '<h3 style="margin-top:32px">Next heading</h3></div></body>',
      ),
    );
    await openReader(page, 'epub', false, { file: archive.generateAsync({ type: 'nodebuffer' }) });
    const frame = page.locator('.epub-container iframe').first().contentFrame();
    const first = frame.getByText('First', { exact: true });
    await expect(first).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(first).toBeInViewport({ ratio: 1 });
    const start = await first.boundingBox();
    const second = await frame.getByText('Second', { exact: true }).boundingBox();
    const end = await frame.getByText('Third', { exact: true }).boundingBox();
    const heading = await frame.getByText('Next heading').boundingBox();
    const session = await page.context().newCDPSession(page);
    const drag = (y, x = start.x + 120) =>
      session.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        button: 'left',
        buttons: 1,
        x,
        y,
      });
    const selected = () =>
      first.evaluate((p) => p.ownerDocument.getSelection().toString().trim().replace(/\s+/g, ' '));
    await page.mouse.move(start.x + 1, start.y + start.height / 2);
    await page.mouse.down();
    await drag(second.y + second.height / 2);
    expect(await selected()).toBe('First Second');
    await drag(end.y + 4);
    expect(await selected()).toBe('First Second Third');
    for (const gap of [2, 10, 20, 28]) {
      await drag(end.y + end.height + gap);
      expect(await selected()).toBe('First Second Third');
    }

    await drag(heading.y + heading.height / 2);
    expect(await selected()).toBe('First Second Third Next heading');
    // The clipped part of the same iframe contains the preceding page.
    await drag(heading.y + heading.height / 2 + 1, start.x - 45);
    expect(await selected()).toBe('First Second Third Next heading');
    await page.mouse.up();
    await expect(page.locator('.reader-selection')).toBeInViewport();

    // Clicks in the gap or beyond the last word must not pick the nearest heading.
    await page.mouse.click(heading.x + 300, heading.y - 10);
    await expect(page.locator('.reader-selection')).toBeHidden();
    expect(await selected()).toBe('');
    for (const y of [heading.y - 10, heading.y + heading.height / 2]) {
      await page.mouse.dblclick(heading.x + 300, y);
      await expect(page.locator('.reader-selection')).toBeHidden();
      expect(await selected()).toBe('');
    }
  });

  test('ignores a selection on a hidden page of the same EPUB chapter', async ({ page }) => {
    await openReader(page, 'epub', false, {
      file: book(1000),
      position: 'epubcfi(/6/2!/4/2/1:17600)',
    });
    const container = page.locator('.epub-container');
    await expect.poll(() => container.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    const paragraph = container.locator('iframe').first().contentFrame().locator('p');
    const selected = await paragraph.evaluate((p) => {
      const selection = p.ownerDocument.getSelection();
      const text = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode();
      selection.setBaseAndExtent(text, 0, text, 5);
      p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

      return selection.toString();
    });
    expect(selected).toBe('');
    await expect(page.locator('.reader-selection')).toBeHidden();
  });

  test('keeps a slow mouse selection in the gap between PDF words', async ({ page }) => {
    const file = pdf(
      false,
      400,
      'BT /F1 20 Tf 40 520 Td (Upper line here) Tj 0 -30 Td (Middle) Tj 84 0 Td (line here) Tj -84 -30 Td (Lower line here) Tj ET',
    );
    await openReader(page, 'pdf', false, { file });
    const layer = page.locator('.reader-pdf-text');
    const first = await layer.getByText('Middle').boundingBox();
    const next = await layer.getByText('line here', { exact: true }).boundingBox();
    const y = first.y + first.height / 2;
    await page.mouse.move(first.x + 1, y);
    await page.mouse.down();
    await page.mouse.move(first.x + first.width - 1, y);
    await page.mouse.move(next.x - 6, y);
    expect(await page.evaluate(() => getSelection().toString().trim())).toBe('Middle');
    await page.mouse.move(next.x + next.width - 1, y);
    await page.mouse.up();
    expect(await page.evaluate(() => getSelection().toString())).toBe('Middle line here');
    await expect(page.locator('.reader-selection')).toBeVisible();
    await page.mouse.click(first.x + first.width / 2, y);
    expect(await page.evaluate(() => getSelection().toString())).toBe('');
    await expect(page.locator('.reader-selection')).toBeHidden();
  });

  test('selecting text in an EPUB chapter clears highlighting in the chapter above', async ({
    page,
  }) => {
    await openReader(page, 'epub', true, { file: book(4) });
    const chapters = page.locator('.epub-container iframe');
    await expect(chapters).toHaveCount(2);
    const first = chapters.first().contentFrame().locator('p');
    const second = chapters.last().contentFrame().locator('p');
    const selected = (paragraph) =>
      paragraph.evaluate((p) => p.ownerDocument.getSelection().toString().trim());
    await first.dblclick({ position: { x: 10, y: 8 } });
    expect(await selected(first)).toBe('Текст');
    await second.dblclick({ position: { x: 10, y: 8 } });
    expect(await selected(second)).toBe('Second');
    expect(await selected(first)).toBe('');
    await first.evaluate((p) => {
      const selection = p.ownerDocument.getSelection();
      selection.selectAllChildren(p);
      p.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', bubbles: true }));
    });
    expect(await selected(first)).toContain('Текст');
    expect(await selected(second)).toBe('');
    await expect(page.locator('.reader-selection')).toBeVisible();
    await first.evaluate((p) => p.ownerDocument.getSelection().removeAllRanges());
    await expect(page.locator('.reader-selection')).toBeHidden();
  });

  test('resizes the EPUB reading area and remembers borderless reading', async ({ page }) => {
    await openReader(page, 'epub', false);
    const area = page.locator('.reader-epub-pages');
    await expect(area.locator('iframe').first()).toBeVisible();
    const initial = await area.boundingBox();
    expect(initial.width).toBeGreaterThan(900);
    await expect(page.locator('.reader-status')).toHaveCount(0);
    const chapters = await page.locator('.reader-viewer-toolbar .ant-select').boundingBox();
    expect(chapters.width).toBe(384);
    expect(chapters.height).toBe(40);
    await expect(page.getByRole('button', { name: 'Назад', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Вперёд', exact: true })).toHaveCount(0);
    const settings = page.getByRole('button', { name: 'Настройки чтения' });
    await settings.click();
    const width = page.getByRole('slider', { name: 'Ширина текста' });
    await expect(width).toBeVisible();
    await expect(page.getByText('Узкая', { exact: true })).toBeVisible();
    await expect(page.getByText('На всю ширину', { exact: true })).toBeVisible();
    await width.press('ArrowRight');
    await expect.poll(async () => (await area.boundingBox()).width).toBeGreaterThan(initial.width);
    await width.press('Home');
    await expect.poll(async () => (await area.boundingBox()).width).toBeLessThan(initial.width);
    await width.press('End');
    await expect(area).toHaveCSS('box-shadow', 'none');
    await page.getByRole('button', { name: 'Закрыть' }).click();
    await page.locator('.reader-hide-panels input').check();
    await expect(area).toHaveCSS('height', '800px');
    await page.keyboard.press('Control');
    await expect(settings).toBeVisible();
    await expect(page.getByRole('button', { name: 'Запустить таймер чтения' })).toHaveCount(0);
    await page.reload();
    await expect(area.locator('iframe').first()).toBeVisible();
    await expect(area).toHaveCSS('width', '1440px');
  });

  test('does not leave an empty toolbar for an EPUB without chapters', async ({ page }) => {
    const archive = await JSZip.loadAsync(await book());
    archive.file(
      'OEBPS/nav.xhtml',
      '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol></ol></nav></body></html>',
    );
    await openReader(page, 'epub', false, {
      file: await archive.generateAsync({ type: 'nodebuffer' }),
    });
    const chapter = page.frameLocator('.reader-epub-pages iframe').first().locator('p');
    await expect(chapter).toBeVisible();
    await expect(page.locator('.reader-viewer-toolbar')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Настройки чтения' })).toBeVisible();
  });

  for (const format of ['pdf', 'epub'])
    test(`automatically records ${format} reading time`, async ({ page }) => {
      const reports = [];
      const positions = [];
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.pathname === '/api/reader/book/position' && request.method() === 'PUT')
          positions.push(request.postDataJSON());
        if (url.pathname === '/api/reader/timer/activity/book')
          reports.push(Object.fromEntries(url.searchParams));
      });
      const start = Date.now();
      await page.clock.setFixedTime(start);
      await openReader(page, format);
      await expect.poll(() => reports.length).toBe(1);
      expect(reports[0]).toMatchObject({ fileVersion: 'v1', readingNumber: '1', seconds: '0' });
      await expect(page.locator('[data-opened="true"]')).toBeVisible();
      if (format === 'pdf') await page.keyboard.press('ArrowRight');
      await page.clock.setFixedTime(start + 35000);
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      await expect.poll(() => reports.at(-1)?.seconds).toBe('35');
      expect(reports.at(-1).sessionId).toBe(reports[0].sessionId);
      if (format === 'pdf')
        await expect
          .poll(() => positions)
          .toContainEqual(expect.objectContaining({ page: 2, sessionId: reports[0].sessionId }));
    });

  for (const scroll of [false, true])
    test(`fits PDF to the selected margins (scroll: ${scroll})`, async ({ page }) => {
      await openReader(page, 'pdf', scroll);
      const canvas = page.locator('.reader-pdf-pages canvas').first();
      await expect(canvas).toBeVisible();
      await page.getByRole('button', { name: 'Настройки чтения' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('combobox', { name: 'Шрифт' })).toHaveCount(0);
      await expect(dialog.getByRole('slider', { name: 'Высота строк' })).toHaveCount(0);
      const margins = dialog.getByRole('slider', { name: 'Поля' });
      await margins.press('Home');
      const area = await page.locator('.reader-document').boundingBox();
      const dimension = scroll ? 'width' : 'height';
      await expect
        .poll(async () => (await canvas.boundingBox())[dimension])
        .toBeCloseTo(area[dimension], 0);
      expect(await canvas.boundingBox()).toEqual(
        await page.locator('.reader-pdf-text').first().boundingBox(),
      );
      if (!scroll)
        expect(
          await page
            .locator('.reader-document')
            .evaluate((el) => el.scrollHeight - el.clientHeight),
        ).toBe(0);
      await margins.press('End');
      await expect
        .poll(async () => (await canvas.boundingBox())[dimension])
        .toBeLessThan(area[dimension]);
    });

  for (const scroll of [false, true])
    test(`fits EPUB below the toolbar when panels change (scroll: ${scroll})`, async ({ page }) => {
      await openReader(page, 'epub', scroll, { file: await book(200) });
      const panel = page.locator('.reader-overlay');
      const container = page.locator('.reader-epub-pages');
      const frame = container.locator('iframe').first();
      await expect(frame).toBeVisible();
      const checkLayout = async () => {
        await expect(container).toBeInViewport({ ratio: 1 });
        const toolbar = await panel.boundingBox();
        const book = await container.boundingBox();
        if (toolbar) expect(book.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
        const pageContent = scroll ? container.locator('.epub-container') : frame;
        await expect
          .poll(async () => (await pageContent.boundingBox())?.height)
          .toBeCloseTo(book.height, 0);

        return book.height;
      };

      const initial = await checkLayout();
      await page.locator('.reader-hide-panels input').check();
      await expect(page.locator('.reader-header')).toBeHidden();
      expect(await checkLayout()).toBeGreaterThan(initial);
      await page.keyboard.press('Control');
      await expect(page.locator('.reader-header')).toBeVisible();
      expect(await checkLayout()).toBe(initial);
      await page.setViewportSize({ width: 960, height: 800 });
      expect(await checkLayout()).toBeLessThan(initial);
    });

  test('uses the full text width in borderless scrolling EPUBs', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('reader-epub-margins', '3'));
    await openReader(page, 'epub', true);
    const body = page.frameLocator('.reader-epub-pages iframe').first().locator('body');
    await expect(body).toBeVisible();
    await page.getByRole('button', { name: 'Настройки чтения' }).click();
    const width = page.getByRole('slider', { name: 'Ширина текста' });
    await expect(width).toHaveAttribute('aria-valuenow', '7');
    await width.press('End');
    await expect(page.locator('.reader-epub-pages')).toHaveCSS('width', '1440px');
    await expect(body).toHaveCSS('padding-left', '12px');
  });

  test('increasing margins shrinks a wide PDF page', async ({ page }) => {
    await openReader(page, 'pdf', true, { file: pdf(false, 1600) });
    const canvas = page.locator('.reader-pdf-pages canvas').first();
    await expect(canvas).toBeVisible();
    await page.getByRole('button', { name: 'Настройки чтения' }).click();
    const margins = page.getByRole('slider', { name: 'Поля' });
    await margins.press('Home');
    await expect(canvas).toHaveCSS('width', '1440px');
    await margins.press('ArrowRight');
    await expect.poll(async () => (await canvas.boundingBox()).width).toBeLessThan(1440);
  });

  test('opens a scrolling PDF with the whole page visible on a wide desktop', async ({ page }) => {
    await page.setViewportSize({ width: 2000, height: 960 });
    await openReader(page, 'pdf');
    const canvas = page.locator('#pdf-page-1 canvas');
    const reader = page.locator('.reader-document');
    await expect(canvas).toBeInViewport({ ratio: 1 });
    const area = await reader.boundingBox();
    const height = area.height - 16; // Default top and bottom margins.
    await expect.poll(async () => (await canvas.boundingBox())?.height).toBeCloseTo(height, 0);
    await page.getByRole('button', { name: 'Настройки чтения' }).click();
    await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
    await expect
      .poll(async () => (await canvas.boundingBox())?.height)
      .toBeCloseTo(height * 1.25, 0);
  });

  test('fits a whole PDF page to the available desktop area', async ({ page }) => {
    await page.setViewportSize({ width: 2000, height: 960 });
    await page.addInitScript(() => localStorage.setItem('reader-pdf-scale', '1.2'));
    await openReader(page, 'pdf', false);
    const canvas = page.locator('.reader-pdf-pages canvas');
    const reader = page.locator('.reader-document');
    const checkFit = async () => {
      const area = await reader.boundingBox();
      const padding = await reader.locator('.reader-pdf-pages').evaluate((element) => {
        const style = getComputedStyle(element);

        return parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      });
      const height = Math.min(area.height - padding, area.width * 1.5);
      await expect.poll(async () => (await canvas.boundingBox())?.height).toBeCloseTo(height, 0);
      await expect(canvas).toBeInViewport({ ratio: 1 });
      expect(await canvas.boundingBox()).toEqual(
        await page.locator('.reader-pdf-text').boundingBox(),
      );
    };

    await expect(page.locator('.reader-pdf-text span').first()).toBeVisible();
    await checkFit();
    await page.locator('.reader-hide-panels input').check();
    await expect(page.locator('.reader-header')).toBeHidden();
    await checkFit();
    await page.setViewportSize({ width: 800, height: 1800 });
    await checkFit();
    await page.keyboard.press('Control');
    await page.getByRole('button', { name: 'Настройки чтения' }).click();
    await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1');
    await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
    await expect(canvas).toHaveCSS('width', '1000px');
    await page.reload();
    await expect(canvas).toHaveCSS('width', '1000px');
  });

  test('keeps the open PDF outline clear of the header actions', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await openReader(page, 'pdf', false, { file: pdf(true) });
    const toolbar = page.locator('.reader-viewer-toolbar');
    await expect(toolbar).toContainText('Introduction');
    const actions = await page.locator('.reader-actions').boundingBox();
    const controls = await toolbar.boundingBox();
    const hide = await page.locator('.reader-hide-panels').boundingBox();
    expect(hide.x + hide.width).toBeLessThanOrEqual(controls.x);
    expect(controls.x + controls.width).toBeLessThanOrEqual(actions.x);
    await toolbar.locator('.ant-select-selector').click();
    const popup = await page.locator('.reader-outline-popup').boundingBox();
    expect(popup.y >= actions.y + actions.height || popup.x + popup.width <= actions.x).toBe(true);
  });

  test('uses the same position control and follows nested chapters in a scrolling PDF', async ({
    page,
  }) => {
    await openReader(page, 'pdf', undefined, { file: pdf(true) });
    const chapter = page.locator('.reader-viewer-toolbar .ant-select-selection-item');
    await expect(chapter).toContainText('Introduction');
    const slider = page.getByRole('slider', { name: 'Позиция в книге' });
    await expect(slider).toBeInViewport();
    expect((await slider.boundingBox()).y).toBeGreaterThan(740);
    await slider.press('End');
    await expect(chapter).toContainText('ExampleProject');
    await expect(slider).toHaveAttribute('aria-valuenow', '2');
    await expect(slider).toBeInViewport();
    await page.getByRole('button', { name: 'Страница 2 из 2' }).click();
    await expect(page.getByLabel('Номер страницы')).toBeFocused();
    await page.getByLabel('Номер страницы').fill('1');
    await page.getByRole('button', { name: 'Перейти к странице' }).click();
    await expect(chapter).toContainText('Introduction');
    await expect(slider).toHaveAttribute('aria-valuenow', '1');
  });

  test('restores the saved PDF page below the toolbar', async ({ page }) => {
    await openReader(page, 'pdf', undefined, { position: 'page:2' });
    const first = page.locator('#pdf-page-1 canvas');
    const last = page.locator('[data-reader-page="2"] canvas');
    await expect(last).toBeInViewport({ ratio: 1 });
    const panel = await page.locator('.reader-overlay').boundingBox();
    await expect
      .poll(async () => (await last.boundingBox()).y)
      .toBeCloseTo(panel.y + panel.height, 0);
    const toolbar = page.locator('.reader-viewer-toolbar');
    await expect(toolbar).toContainText('Страница 2 из 2');
    await expect(first).not.toBeInViewport();
    await expectRenderedPage(page, 'pdf', 1);
    await page.locator('.reader-document').evaluate((el) => el.scrollTo(0, 0));
    await expect(toolbar).toContainText('Страница 1 из 2');
    await expect(last).not.toBeInViewport();
    await expectRenderedPage(page, 'pdf', 2);
    await page.locator('[data-reader-page="2"]').evaluate((el) => el.scrollIntoView());
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(toolbar).toContainText('Страница 2 из 2');
  });
});

test('restores the last chapter of a 120-chapter EPUB on opening', async ({ page }) => {
  const archive = await JSZip.loadAsync(await book(110));
  const chapter = await archive.file('OEBPS/a.xhtml').async('string');
  let opf = await archive.file('OEBPS/book.opf').async('string');
  for (let i = 2; i < 120; i++) {
    archive.file(`OEBPS/c${i}.xhtml`, chapter.replace('<p ', `<p id="c${i}" `));
    opf = opf
      .replace(
        '</manifest>',
        `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/></manifest>`,
      )
      .replace('</spine>', `<itemref idref="c${i}"/></spine>`);
  }

  archive.file('OEBPS/book.opf', opf);
  await openReader(page, 'epub', false, {
    file: archive.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }),
    position: 'epub:119:0',
  });
  await expect(
    page.frameLocator('.reader-epub-pages iframe').last().locator('#c119'),
  ).toBeVisible();
  await expect(page.locator('.reader-progress [role="slider"]')).toHaveAttribute(
    'aria-valuenow',
    /^99/,
  );
});

test('centers the reader spinner in the viewport while downloading a book', async ({ page }) => {
  let release;
  const file = new Promise((resolve) => {
    release = resolve;
  });
  await openReader(page, 'epub', false, { file });
  const spinner = page.getByLabel('Загрузка…').locator('.ant-spin-dot-holder');
  try {
    await expect(spinner).toBeVisible();
    for (const viewport of [page.viewportSize(), { width: 1280, height: 800 }]) {
      await page.setViewportSize(viewport);
      const box = await spinner.boundingBox();
      expect(box.x + box.width / 2).toBeCloseTo(viewport.width / 2, 0);
      expect(box.y + box.height / 2).toBeCloseTo(viewport.height / 2, 0);
      await page.locator('.reader-header a').click({ trial: true });
    }
  } finally {
    release();
  }

  await expect(page.frameLocator('iframe').first().locator('p')).toBeVisible();
  await expect(spinner).toBeHidden();
});

test('EPUB text and translucent panels follow the site theme independently of the device', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('book-activity-theme', 'dark'));
  await openReader(page, 'epub', false);
  const chapter = page.frameLocator('.reader-epub-pages iframe').first().locator('p').first();
  await expect(chapter).toBeVisible();
  await expect(chapter).toHaveCSS('color', 'rgb(237, 243, 248)');
  await expect(page.locator('.reader-page')).toHaveCSS('background-color', 'rgb(23, 33, 43)');
  await page.touchscreen.tap(160, 350);
  for (const panel of [page.locator('.reader-header'), page.locator('.reader-viewer-toolbar')]) {
    await expect(panel).toBeVisible();
    await expect(panel).toHaveCSS('background-color', /0\.84\)$/);
    await expect(panel).toHaveCSS('opacity', '1');
  }
});

for (const scroll of [true, false])
  test(`keeps chapter controls and settings visible after choosing a chapter (scroll: ${scroll})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openReader(page, 'epub', scroll);
    await expect(page.frameLocator('iframe').first().locator('p')).toBeVisible();
    await page.touchscreen.tap(195, 400);
    const header = page.locator('.reader-header');
    const settings = page.getByRole('button', { name: 'Настройки чтения' });
    await expect(header).toBeVisible();
    const chapters = page.getByRole('combobox', { name: 'Глава' });
    // iPhone Safari zooms on focus when the input font is smaller than 16px.
    const fontSize = await chapters.evaluate((input) =>
      parseFloat(getComputedStyle(input).fontSize),
    );
    expect(fontSize).toBeGreaterThanOrEqual(16);
    const scale = await page.evaluate(() => visualViewport.scale);
    await chapters.tap();
    await expect(chapters).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => visualViewport.scale)).toBe(scale);
    await page.locator('.ant-select-item-option').getByText('Second chapter').tap();
    await expect(
      page.frameLocator('iframe').last().locator('p').getByText('Second chapter text'),
    ).toBeInViewport();
    await expect(header).toBeInViewport({ ratio: 1 });
    await expect(settings).toBeInViewport({ ratio: 1 });
    await settings.tap();
    await expect(page.getByRole('dialog', { name: 'Настройки чтения' })).toBeVisible();
  });

test('applies EPUB typography to styled text and restores the book defaults', async ({ page }) => {
  await openReader(page, 'epub', false, {
    file: book(100, 'font-family:monospace;line-height:24px'),
  });
  const text = page.frameLocator('.reader-epub-pages iframe').first().locator('p');
  await expect(text).toHaveCSS('font-family', 'monospace');
  const settings = page.getByRole('button', { name: 'Настройки чтения' });
  const font = page.getByRole('combobox', { name: 'Шрифт' });
  const height = page.getByRole('slider', { name: 'Высота строк' });
  const openSettings = async () => {
    await page.touchscreen.tap(160, 350);
    await settings.tap();
    await expect(font).toBeVisible();
    await font.tap();
  };

  await openSettings();
  await page.locator('.ant-select-item-option').getByText('Georgia').tap();
  await height.press('End');
  await expect(text).toHaveCSS('font-family', /Georgia/);
  await expect(text).toHaveCSS('line-height', '32px');
  await page.reload();
  await expect(text).toHaveCSS('font-family', /Georgia/);
  await expect(text).toHaveCSS('line-height', '32px');
  await openSettings();
  await page.locator('.ant-select-item-option').getByText('Как в книге').tap();
  await height.press('Home');
  await expect(text).toHaveCSS('font-family', 'monospace');
  await expect(text).toHaveCSS('line-height', '24px');
});

for (const scroll of [true, false])
  test(`keeps chapter controls aligned with sections inside one EPUB file (scroll: ${scroll})`, async ({
    page,
  }) => {
    const archive = await JSZip.loadAsync(await book(100));
    const nav = await archive.file('OEBPS/nav.xhtml').async('string');
    archive.file(
      'OEBPS/nav.xhtml',
      nav.replace(
        'a.xhtml">Chapter</a>',
        'a.xhtml#chapter">Chapter</a><ol><li><a href="a.xhtml#' +
          encodeURIComponent('часть') +
          '">Part one</a></li><li><a href="a.xhtml#end">End</a></li><li><a href="a.xhtml#missing">Missing</a></li></ol>',
      ),
    );
    const chapter = await archive.file('OEBPS/a.xhtml').async('string');
    archive.file(
      'OEBPS/a.xhtml',
      chapter
        .replace('<body>', '<body><h1 id="chapter">Chapter</h1>')
        .replace(
          '</body>',
          '<h2 id="часть">Part one</h2><p>' +
            'Section text. '.repeat(500) +
            '</p><h2 id="end">End</h2></body>',
        ),
    );
    await openReader(page, 'epub', scroll, { file: archive.generateAsync({ type: 'nodebuffer' }) });
    const frame = page.frameLocator('iframe').first();
    await expect(frame.locator('p').first()).toBeVisible();
    await page.touchscreen.tap(160, 350);
    const current = page.locator('.reader-viewer-toolbar .ant-select-selection-item');
    await expect(current).toHaveText('Chapter');
    const choose = async (label) => {
      await page.getByRole('combobox', { name: 'Глава' }).tap();
      await page.locator('.ant-select-item-option').getByText(label, { exact: true }).tap();
    };

    await choose('Part one');
    await expect(frame.locator('#часть')).toBeInViewport();
    // In paginated mode the heading may be halfway down the page.
    if (!scroll) await page.touchscreen.tap(page.viewportSize().width - 40, 350);
    await expect(current).toHaveText('Part one');
    await choose('Chapter');
    await expect(current).toHaveText('Chapter');
  });

for (const jumpToSaved of [true, false])
  test(`paginated reader handles a saved EPUB position without writing back (jump: ${jumpToSaved})`, async ({
    page,
  }) => {
    const writes = [];
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().endsWith('/position'))
        writes.push(req.postDataJSON());
    });
    const options = { file: book(400), position: 'epubcfi(/6/2!/4/2/1:6200)' };
    await openReader(page, 'epub', false, options);
    const container = page.locator('.epub-container');
    await expect(container.locator('iframe').first()).toBeVisible();
    await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
    const offset = () => container.evaluate((el) => el.scrollLeft);
    await expect.poll(offset).toBeGreaterThan(0);
    const start = await offset();
    await page.route('**/api/reader/book/position', (route) =>
      route.fulfill({
        json: {
          version: 'v1',
          fileName: 'book.epub',
          positionVersion: 'pc',
          position: 'epubcfi(/6/2!/4/2/1:15500)',
        },
      }),
    );
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const prompt = page.getByRole('dialog', { name: 'Место чтения изменилось' });
    await expect(prompt).toHaveCSS('opacity', '1');
    const jump = prompt.getByRole('button', { name: 'Перейти', exact: true });
    await expect(jump).toBeVisible();
    expect(await offset()).toBe(start);
    if (jumpToSaved) {
      await jump.tap();
      await expect(prompt).toBeHidden();
      await expect.poll(offset).toBeGreaterThan(start);
    } else {
      await prompt.getByRole('button', { name: 'Остаться здесь' }).tap();
      await expect(prompt).toBeHidden();
      expect(await offset()).toBe(start);
    }

    const beforeResize = await offset();
    await page.setViewportSize({ width: 720, height: 390 });
    await expect.poll(offset).not.toBe(beforeResize);
    await expect.poll(offset).toBeGreaterThan(0);
    await page.touchscreen.tap(360, 240);
    await page.getByRole('button', { name: 'Настройки чтения' }).tap();
    await page.getByRole('slider', { name: 'Размер текста' }).press('End');
    await expect(page.frameLocator('iframe').first().locator('body')).toHaveCSS(
      'font-size',
      /^26\.7/,
    );
    await page.getByRole('button', { name: 'Закрыть' }).tap();
    await expect(page.getByRole('dialog')).toBeHidden();
    expect(await page.evaluate(() => sessionStorage.getItem('reader-position:book'))).toBeNull();
    expect(writes).toEqual([]);
    await page.touchscreen.tap(650, 250);
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].positionVersion).toBe('pc');
  });

test('keeps the current EPUB passage visible when changing line height', async ({ page }) => {
  await openReader(page, 'epub', true, { file: book(400) });
  const chapter = page.frameLocator('.reader-epub-pages iframe').first().locator('p');
  await expect(chapter).toBeVisible();
  const container = page.locator('.epub-container');
  await page.touchscreen.tap(160, 350);
  const rail = page.locator('.reader-progress .ant-slider-rail');
  const box = await rail.boundingBox();
  const session = await page.context().newCDPSession(page);
  const touch = (type, fraction) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        fraction === undefined
          ? []
          : [{ x: box.x + box.width * fraction, y: box.y + box.height / 2 }],
    });

  await touch('touchStart', 0);
  await touch('touchMove', 0.5);
  await expect(page.locator('.reader-position-bar')).toContainText(/5\d%|4\d%/);
  expect((await rail.boundingBox()).width).toBe(box.width);
  expect(await container.evaluate((el) => el.scrollTop)).toBe(0);
  await touch('touchEnd');
  await expect(page.getByRole('slider', { name: 'Позиция в книге' })).not.toHaveAttribute(
    'aria-valuenow',
    '0',
  );
  await page.getByRole('button', { name: 'Настройки чтения' }).tap();
  const position = () => container.evaluate((el) => el.scrollTop / el.scrollHeight);
  const initial = await position();
  const height = await container.evaluate((el) => el.scrollHeight);
  expect(initial).toBeGreaterThan(0.4);
  await page.getByRole('slider', { name: 'Высота строк' }).press('End');
  await expect(chapter).toHaveCSS('line-height', '32px');
  await expect
    .poll(() => container.evaluate((el) => el.scrollHeight))
    .toBeGreaterThan(height * 1.5);
  await expect.poll(position).toBeCloseTo(initial, 1);
});

test('switching from scrolling keeps EPUB text aligned', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const positions = [];
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname === '/api/reader/book/position' &&
      request.method() === 'PUT'
    )
      positions.push(request.postDataJSON().position);
  });
  await openReader(page, 'epub', true, { file: await book(200) });
  const container = page.locator('.epub-container');
  await expect(container.locator('iframe').first()).toBeVisible();
  await page.touchscreen.tap(195, 400);
  const progress = page.getByRole('slider', { name: 'Позиция в книге' });
  await expect(progress).toBeEnabled();
  await progress.focus();
  await page.keyboard.press('End');
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  await expect.poll(() => container.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const finalChapter = page.frameLocator('.epub-container iframe').last().locator('p');
  await expect(finalChapter).toHaveText('Second chapter text');
  await expect(finalChapter).toBeInViewport();
  await expect.poll(() => positions.length).toBeGreaterThan(0);
  const savedPosition = positions.at(-1);
  await page.getByRole('button', { name: 'Настройки чтения' }).click();
  const settings = page.getByRole('dialog', { name: 'Настройки чтения' });
  await expect(settings).toHaveCSS('opacity', '1');
  await expect(page.getByRole('checkbox', { name: 'Анимация перелистывания' })).toBeDisabled();
  await settings.getByText('Прокрутка страниц', { exact: true }).tap();
  await expect(settings.getByRole('checkbox', { name: 'Прокрутка страниц' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Анимация перелистывания' })).toBeEnabled();
  await page.getByRole('button', { name: 'Закрыть' }).click();
  await expect(progress).toBeInViewport();
  await expect(container.locator('iframe').first()).toBeVisible();
  await expect.poll(() => container.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await expect
    .poll(() =>
      container.evaluate((el) => {
        const remainder = el.scrollLeft % el.clientWidth;

        return Math.min(remainder, el.clientWidth - remainder);
      }),
    )
    .toBeLessThan(2);
  await page.getByRole('button', { name: 'Настройки чтения' }).click();
  await settings.getByText('Прокрутка страниц', { exact: true }).tap();
  await expect(settings.getByRole('checkbox', { name: 'Прокрутка страниц' })).toBeChecked();
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  await settings.getByText('Прокрутка страниц', { exact: true }).tap();
  await expect(settings.getByRole('checkbox', { name: 'Прокрутка страниц' })).not.toBeChecked();
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  await expect.poll(() => positions.at(-1)).toBe(savedPosition);
  await expect(finalChapter).toBeInViewport();
});

test('shows settings with the toolbar on a landscape phone', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await openReader(page, 'epub', false);
  await expect(page.frameLocator('iframe').first().locator('p')).toBeVisible();
  const header = page.locator('.reader-header');
  const settings = page.getByRole('button', { name: 'Настройки чтения' });
  await expect(header).toBeHidden();
  await expect(settings).toBeHidden();
  await page.touchscreen.tap(320, 220);
  await expect(header).toBeVisible();
  await expect(page.locator('[data-reader-turn=next]')).toBeHidden();
  await settings.tap();
  await expect(page.getByRole('checkbox', { name: 'Прокрутка страниц' })).toBeVisible();
});

test.describe('mobile PDF', () => {
  test.use({ deviceScaleFactor: 3, viewport: { width: 390, height: 844 } });

  test('keeps long and nested chapter titles on screen and opens the selected page', async ({
    page,
  }) => {
    await openReader(page, 'pdf', false, { file: pdf(true) });
    await expect(page.locator('.reader-pdf-text span').first()).toBeVisible();
    await page.touchscreen.tap(195, 400);
    const contents = page.locator('.reader-viewer-toolbar .ant-select-selector');
    await contents.tap();
    const chapter = page.getByRole('option', { name: /Introduction to design patterns/ });
    const section = page.getByRole('option', { name: /ExampleProject/ });
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await fits(contents, width);
      for (const item of [chapter, section]) {
        await fits(item, width);
        expect(
          await item.evaluate(
            (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
          ),
        ).toBe(true);
      }
    }

    await section.tap();
    await expect(contents).toContainText('ExampleProject');
    await expect(page.locator('.reader-viewer-toolbar')).toContainText('Страница 2 из 2');
  });

  test('seeks with the bottom slider while the toolbar stays open', async ({ page }) => {
    await openReader(page, 'pdf');
    const rail = page.locator('.reader-progress .ant-slider-rail');
    await expect(page.locator('.reader-pdf-text span').first()).toBeVisible();
    await expect(rail).toBeHidden();
    await page.touchscreen.tap(195, 400);
    await expect(rail).toBeVisible();
    const box = await rail.boundingBox();
    expect(box.y).toBeGreaterThan(760);
    await page.touchscreen.tap(box.x + box.width * 0.85, box.y + box.height / 2);
    await expect(page.locator('.reader-viewer-toolbar')).toContainText('Страница 2 из 2');
    await expect(page.locator('.reader-header')).toBeVisible();
    await expect(rail).toBeInViewport();
  });

  test('fits pages at 100% and leaves only the page gap when scrolling', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('reader-pdf-scale', '1'));
    await openReader(page, 'pdf', true);
    const pages = page.locator('.reader-pdf-pages canvas');
    await expect(page.locator('.reader-pdf-text span')).toHaveCount(2);
    const first = await pages.first().boundingBox();
    const second = await pages.last().boundingBox();
    expect(second.y - first.y - first.height).toBeCloseTo(16, 0);
    expect(first.width).toBe(390);
    expect(first.height).toBe(585);
    await page.setViewportSize({ width: 430, height: 900 });
    await expect(pages.first()).toHaveCSS('width', '430px');
    await expect(pages.first()).toHaveCSS('height', '645px');
  });

  test('restores horizontal pan after a zoomed page scrolls out of view', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('reader-pdf-scale', '1.5'));
    await openReader(page, 'pdf', true, { file: pdf(false, 400, undefined, 3) });
    const first = page.locator('#pdf-page-1 [data-reader-pan]');
    await expect(first.locator('canvas')).toHaveCSS('width', '585px');
    await first.evaluate((el) => {
      el.scrollLeft = 100;
    });
    await page.locator('#pdf-page-3').evaluate((el) => el.scrollIntoView());
    await page.evaluate(() => window.scrollBy(0, 10));
    await expect(first).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(first.locator('canvas')).toHaveCSS('width', '585px');
    await expect.poll(() => first.evaluate((el) => el.scrollLeft)).toBe(100);
  });

  test('keeps a painted page on screen throughout a turn', async ({ page }) => {
    await openReader(page, 'pdf', false);
    await expectRenderedPage(page, 'pdf', 1);
    const first = page.locator('[data-reader-page="1"] canvas');
    const frames = await first.evaluate(async (canvas) => {
      const height = canvas.getBoundingClientRect().height;
      document.querySelector('[data-reader-turn=next]').click();
      for (;;) {
        await new Promise(requestAnimationFrame);
        const visible = [...document.querySelectorAll('.reader-pdf-pages canvas')].filter(
          (el) => el.getBoundingClientRect().height > 0,
        );
        if (!visible.length || visible.some((el) => el.getBoundingClientRect().height !== height))
          return 'layout jump';
        const next = visible.find((el) => el !== canvas);
        if (!next) continue;
        const pixels = next.getContext('2d').getImageData(0, 0, next.width, next.height).data;

        return pixels.some((red, i) => i % 4 === 0 && red < 100 && pixels[i + 3] === 255)
          ? 'painted'
          : 'blank';
      }
    });
    expect(frames).toBe('painted');
    await expectRenderedPage(page, 'pdf', 2);
  });

  test('keeps the page boundary steady when scrolling back to a short page', async ({ page }) => {
    await openReader(page, 'pdf', true, { position: 'page:2', file: pdf(false, 1600) });
    const first = page.locator('#pdf-page-1 canvas');
    const last = page.locator('#pdf-page-2 canvas');
    await expect(last).toHaveCSS('height', '585px');
    await page.evaluate(() => window.scrollBy(0, -60));
    await expect(first).toHaveCSS('height', '146.25px');
    await expect.poll(async () => (await last.boundingBox()).y).toBeCloseTo(60, 0);
    await expect(page.locator('.reader-viewer-toolbar')).toContainText('Страница 1 из 2');
  });

  test('restores a short final page at the top when reopening the book', async ({ page }) => {
    await openReader(page, 'pdf', undefined, { position: 'page:2' });
    const last = page.locator('.reader-pdf-pages canvas').last();
    await expect(last).toHaveCSS('height', '585px');
    await expect.poll(async () => (await last.boundingBox()).y).toBeCloseTo(0, 0);
    await expect(page.locator('.reader-viewer-toolbar')).toContainText('Страница 2 из 2');
  });

  test('renders at screen density while keeping text aligned through zoom', async ({ page }) => {
    await openReader(page, 'pdf', false);
    const canvas = page.locator('.reader-pdf-pages canvas');
    const layer = page.locator('.reader-pdf-text');
    await expect(layer.locator('span').first()).toHaveText('A selected passage in this book');
    await expect(canvas).toHaveJSProperty('width', 1170);
    await expect(canvas).toHaveJSProperty('height', 1755);
    expect(await canvas.boundingBox()).toEqual(await layer.boundingBox());
    const surface = page.locator('[data-reader-page]');
    await expect(surface).toHaveCSS('touch-action', 'pan-y pinch-zoom');
    await page.touchscreen.tap(195, 400);
    await page.getByRole('button', { name: 'Настройки чтения' }).click();
    await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1');
    await page.getByRole('button', { name: 'Увеличить масштаб' }).click();
    await expect(canvas).toHaveCSS('width', '487.5px');
    await expect(canvas).toHaveJSProperty('width', 1463);
    await expect(surface).toHaveCSS('touch-action', 'auto');
    expect(await surface.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(90);
    expect(await canvas.boundingBox()).toEqual(await layer.boundingBox());
    await page.getByRole('dialog').getByRole('button', { name: 'Закрыть' }).click();
    const text = layer.locator('span').first();
    await expect(text).toHaveText('A selected passage in this book');
    // The second half of the selectable line must have ink beneath it, even after zoom.
    await expect
      .poll(() =>
        text.evaluate((span) => {
          const canvas = document.querySelector('.reader-pdf-pages canvas');
          const page = canvas.getBoundingClientRect();
          const line = span.getBoundingClientRect();
          const scale = canvas.width / page.width;
          const pixels = canvas
            .getContext('2d')
            .getImageData(
              (line.left + line.width / 2 - page.left) * scale,
              (line.top - page.top) * scale,
              (line.width / 2) * scale,
              line.height * scale,
            );

          return pixels.data.some(
            (value, i) => i % 4 === 0 && value < 128 && pixels.data[i + 3] > 0,
          );
        }),
      )
      .toBe(true);
  });

  test('limits the bitmap at 300% without shrinking the page', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('reader-pdf-scale', '3'));
    await openReader(page, 'pdf', false);
    const canvas = page.locator('.reader-pdf-pages canvas');
    await expect(canvas).toHaveCSS('width', '1170px');
    await expect(canvas).toHaveCSS('height', '1755px');
    const size = await canvas.evaluate(({ width, height }) => ({ width, height }));
    expect(size.height).toBeGreaterThan(1755);
    expect(size.height).toBeLessThanOrEqual(4096);
    expect(size.width * size.height).toBeLessThanOrEqual(8 * 1024 * 1024);
  });
});

test('shows the file error and reader navigation when a PDF cannot open', async ({ page }) => {
  await openReader(page, 'pdf', false, { file: Buffer.from('invalid pdf') });
  const alert = page.getByRole('alert').filter({ hasText: 'PDF' });
  await expect(alert).toBeVisible();
  await expect(page.locator('.reader-header')).toBeVisible();
  await expect(alert).toBeInViewport();
  expect(
    await alert.evaluate((el) => {
      const rect = el.getBoundingClientRect();

      return el.contains(document.elementFromPoint(rect.left + 4, rect.top + rect.height / 2));
    }),
  ).toBe(true);
});

function touchGesture(page) {
  let timeStamp = 0;

  return (type, x, elapsed = 16) => {
    timeStamp += elapsed;

    return page.locator('.reader-view').evaluate(
      (el, { type, x, timeStamp }) => {
        const point = { clientX: x, clientY: 200 };
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'timeStamp', { value: timeStamp });
        el.dispatchEvent(
          Object.assign(event, {
            touches: type === 'touchend' ? [] : [point],
            changedTouches: [point],
          }),
        );
      },
      { type, x, timeStamp },
    );
  };
}

test('paginated reader handles visible browser bars without scrolling the EPUB offscreen', async ({
  page,
}) => {
  await openReader(page, 'epub', false);
  await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
  const area = page.locator('.reader-epub-pages');
  await page.evaluate(() => {
    // Playwright has no browser bars. On a phone, 100vh can exceed 100dvh.
    for (const sheet of document.styleSheets)
      for (const rule of sheet.cssRules)
        if (rule.style?.minHeight.includes('100vh'))
          rule.style.minHeight = rule.style.minHeight.replace('100vh', 'calc(100dvh + 112px)');
    window.scrollTo(0, 40);
  });
  expect(await area.boundingBox()).toMatchObject({ y: 0, height: page.viewportSize().height });
});

for (const acrossChapters of [false, true])
  test(`paginated reader handles EPUB swipe release without flashing another page (chapter boundary: ${acrossChapters})`, async ({
    page,
  }) => {
    await openReader(page, 'epub', false, { file: book(acrossChapters ? 1 : 200) });
    await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
    const container = page.locator('.epub-container');
    const gesture = touchGesture(page);
    let savedPosition;
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().endsWith('/position'))
        savedPosition = req.postDataJSON().position;
    });

    for (const [from, to] of [
      [240, 90],
      [90, 240],
    ]) {
      await gesture('touchstart', from);
      await gesture('touchmove', to, 300);
      const positions = await container.evaluate(async (el, x) => {
        const frame = el.querySelector('iframe');
        const left = () => Math.round(frame.getBoundingClientRect().left);
        const positions = [left()];
        el.dispatchEvent(
          Object.assign(new Event('touchend', { bubbles: true }), {
            changedTouches: [{ clientX: x, clientY: 200 }],
          }),
        );
        // Sample the same points on the animation timeline regardless of WebKit's frame rate.
        const [animation] = frame.getAnimations();
        animation.pause();
        const duration = animation.effect.getComputedTiming().endTime;
        for (let step = 0; step < 16; step++) {
          animation.currentTime = (duration * step) / 16;
          await new Promise(requestAnimationFrame);
          positions.push(left());
        }

        animation.finish();
        await new Promise(requestAnimationFrame);
        positions.push(left());

        return positions;
      }, to);

      const width = await container.evaluate((el) => el.clientWidth);
      expect(positions[0]).toBe(to < from ? -150 : 150 - width);
      expect(positions.at(-1)).toBe(to < from ? -width : 0);
      expect(positions).toEqual([...positions].sort((a, b) => Math.sign(to - from) * (a - b)));
      if (acrossChapters)
        await expect
          .poll(() => savedPosition)
          .toContain(to < from ? 'epubcfi(/6/4' : 'epubcfi(/6/2');
    }
  });

test('paginated reader handles both directions in a right-to-left EPUB', async ({ page }) => {
  await openReader(page, 'epub', false, { file: book(200, '', 'rtl') });
  await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
  const position = () => page.locator('.epub-container').evaluate((el) => el.scrollLeft);
  const gesture = touchGesture(page);
  await gesture('touchstart', 60);
  await gesture('touchmove', 240);
  await gesture('touchend', 240);
  await expect.poll(position).toBeLessThan(0);
  await gesture('touchstart', 240);
  await gesture('touchmove', 60);
  await gesture('touchend', 60);
  await expect.poll(position).toBe(0);
});

for (const format of ['epub', 'pdf'])
  test(
    format + ' paginated reader handles a reversible drag without changing position',
    async ({ page }) => {
      await openReader(page, format, false);
      await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
      await expectRenderedPage(page, format, 1);
      const surface = page
        .locator(format === 'pdf' ? '#pdf-page-1 canvas' : '.epub-view iframe')
        .first();
      const left = async () => (await surface.boundingBox()).x;
      const origin = await left();
      const gesture = touchGesture(page);
      await gesture('touchstart', 100);
      await gesture('touchmove', 250);
      expect(await left()).toBeCloseTo(origin, 0);
      await gesture('touchend', 250);

      await gesture('touchstart', 260);
      await gesture('touchmove', 110);
      await expect.poll(left).toBeCloseTo(origin - 150, 0);
      await expectRenderedPage(page, format, 1);
      if (format === 'pdf') {
        await expect(page.locator('#pdf-page-2 canvas')).toBeInViewport();
      } else {
        expect((await surface.boundingBox()).width).toBeGreaterThanOrEqual(
          page.viewportSize().width * 2,
        );
      }

      await gesture('touchmove', 255);
      await gesture('touchend', 255);
      await expect.poll(left).toBeCloseTo(origin, 0);
      await expectRenderedPage(page, format, 1);
      await expect(page.locator('.reader-header')).toBeHidden();

      await gesture('touchstart', 260);
      await gesture('touchmove', 80);
      await gesture('touchcancel', 80);
      await expect.poll(left).toBeCloseTo(origin, 0);
      await expectRenderedPage(page, format, 1);

      // The last movement back may arrive in touchend alone.
      await gesture('touchstart', 260);
      await gesture('touchmove', 100);
      await gesture('touchend', 210);
      await expect.poll(left).toBeCloseTo(origin, 0);
      await expectRenderedPage(page, format, 1);

      // The same short distance only turns a page when flicked.
      await gesture('touchstart', 260);
      await gesture('touchmove', 210, 400);
      await gesture('touchend', 210);
      await expect.poll(left).toBeCloseTo(origin, 0);
      await expectRenderedPage(page, format, 1);
      await gesture('touchstart', 260);
      await gesture('touchmove', 210, 40);
      await gesture('touchend', 210);
      await expectRenderedPage(page, format, 2);
    },
  );

for (const format of ['epub', 'pdf'])
  test(
    format + ' paginated reader handles gestures on the visible page',
    async ({ page, browserName }) => {
      await openReader(page, format, false);
      const header = page.locator('.reader-header');
      const position = async () =>
        format === 'pdf'
          ? Number(await page.locator('[data-reader-page]').getAttribute('data-reader-page'))
          : page.locator('.epub-container').evaluate((el) => el.scrollLeft);
      await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
      await expect(
        format === 'pdf'
          ? page.locator('[data-reader-page] canvas')
          : page.frameLocator('iframe').first().locator('p'),
      ).toBeVisible();
      const { width } = page.viewportSize();
      const tap = (fraction) => page.touchscreen.tap(Math.round(width * fraction), 390);
      const start = await position();
      const surface = page
        .locator(format === 'pdf' ? '.reader-pdf-pages canvas' : '.reader-epub-pages iframe')
        .first();
      const bounds = await surface.boundingBox();
      const settings = page.getByRole('button', { name: 'Настройки чтения' });
      await expect(settings).toBeHidden();
      const progress = page.getByRole('slider', { name: 'Позиция в книге' });
      await tap(0.9);
      await expect.poll(position).toBeGreaterThan(start);
      await expect(header).toBeHidden();
      await tap(0.1);
      await expect.poll(position).toBe(start);
      await expect(progress).toBeHidden();
      await tap(0.5);
      await expect(progress).toBeInViewport();
      await expect(header).toBeVisible();
      for (const direction of ['previous', 'next'])
        await expect(page.locator('[data-reader-turn=' + direction + ']')).toBeHidden();

      await expect.poll(() => surface.boundingBox()).toEqual(bounds);
      expect(await position()).toBe(start);
      await tap(0.5);
      await expect(progress).toBeHidden();
      await expect(header).toBeHidden();
      await expect(settings).toBeHidden();
      expect(await surface.boundingBox()).toEqual(bounds);
      await tap(0.5);
      const notes = await page.locator('.reader-open-notes').boundingBox();
      expect(await settings.boundingBox()).toMatchObject({
        y: notes.y,
        width: notes.width,
        height: notes.height,
      });
      await settings.tap();
      const dialog = page.getByRole('dialog', { name: 'Настройки чтения' });
      await expect(dialog.getByRole('checkbox', { name: /Прокрутка/ })).toBeVisible();
      await expect(dialog.getByRole('checkbox', { name: 'Анимация перелистывания' })).toBeChecked();
      await expect(
        format === 'pdf'
          ? dialog.getByRole('button', { name: 'Увеличить' })
          : dialog.getByRole('slider', { name: 'Размер текста' }),
      ).toBeVisible();
      await dialog.getByRole('button', { name: 'Закрыть' }).tap();
      await expect(dialog).toBeHidden();
      await tap(0.5);
      await expect(header).toBeHidden();
      const session = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
      const swipe = async (from, to) => {
        if (!session) {
          // Playwright exposes native taps on WebKit but no native swipe API.
          await page.evaluate(
            ({ from, to, width }) => {
              const target = document.elementFromPoint(width * from, 390);
              for (const [type, fraction] of [
                ['touchstart', from],
                ['touchmove', to],
                ['touchend', to],
              ]) {
                const point = { clientX: fraction * width, clientY: 390 };
                const event = Object.assign(new Event(type, { bubbles: true }), {
                  touches: type === 'touchend' ? [] : [point],
                  changedTouches: [point],
                });
                target.dispatchEvent(event);
              }
            },
            { from, to, width },
          );

          return;
        }

        for (const [type, x] of [
          ['touchStart', from],
          ['touchMove', (from + to) / 2],
          ['touchMove', to],
          ['touchEnd', null],
        ]) {
          await session.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: x === null ? [] : [{ x: width * x, y: 390 }],
          });
        }
      };

      const passage =
        format === 'pdf'
          ? page.locator('.reader-pdf-text span').first()
          : page.frameLocator('iframe').first().locator('p');
      await passage.evaluate((el) => {
        const text = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode();
        el.ownerDocument.getSelection().setBaseAndExtent(text, 0, text, 5);
      });
      await swipe(0.8, 0.2);
      await expect.poll(position).toBeGreaterThan(start);
      await swipe(0.2, 0.8);
      await expect.poll(position).toBe(start);
      expect(await passage.evaluate((el) => el.ownerDocument.getSelection().toString())).toBe('');
    },
  );

async function expectRenderedPage(page, format, number) {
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

for (const format of ['epub', 'pdf'])
  test(
    format + ' animates page turns in both directions and remembers the opt-out',
    async ({ page }) => {
      await page.addInitScript(() => {
        window.turns = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (...args) {
          const animation = animate.apply(this, args);
          if (this.closest('.reader-document')) {
            // Sample the rendered page without depending on the test runner's frame rate.
            animation.currentTime = 150;
            const offset = new DOMMatrixReadOnly(getComputedStyle(this).transform).m41;
            animation.currentTime = 0;
            window.turns.push(offset);
          }

          return animation;
        };
      });
      await openReader(page, format, false);
      const ready = page.locator('[data-reader-turn=next]');
      const turns = () => page.evaluate(() => window.turns);
      await expect(ready).toBeEnabled();
      await expectRenderedPage(page, format, 1);
      expect(await turns()).toEqual([]);
      if (format === 'epub') {
        // Return immediately, before EPUB.js publishes its next location.
        await page.locator('.epub-container').evaluate((el) => {
          el.addEventListener(
            'scroll',
            () => document.querySelector('[data-reader-turn=previous]').click(),
            { once: true },
          );
        });
      }

      await page.keyboard.press('ArrowRight');
      if (format === 'pdf') {
        await expect.poll(turns).toHaveLength(1);
        await page.keyboard.press('ArrowLeft');
      }

      await expect.poll(turns).toHaveLength(2);
      const [forward, backward] = await turns();
      expect(forward).toBeGreaterThan(30);
      expect(backward).toBeLessThan(-30);

      const settings = page.getByRole('button', { name: 'Настройки чтения' });
      const animation = page.getByRole('checkbox', { name: 'Анимация перелистывания' });
      await page.touchscreen.tap(160, 350);
      await settings.tap();
      await animation.uncheck();
      await page.reload();
      await expect(ready).toBeEnabled();
      await page.touchscreen.tap(160, 350);
      await settings.tap();
      await expect(animation).not.toBeChecked();
      await page.getByRole('button', { name: 'Закрыть' }).tap();
      await expect(page.getByRole('dialog')).toBeHidden();
      await page.mouse.move(160, 350);
      await page.mouse.wheel(0, 100);
      await expectRenderedPage(page, format, 2);
      expect(await turns()).toEqual([]);

      await settings.tap();
      await animation.check();
      await page.getByRole('button', { name: 'Закрыть' }).tap();
      await expect(page.getByRole('dialog')).toBeHidden();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.mouse.move(160, 350);
      await page.mouse.wheel(0, -100);
      await expectRenderedPage(page, format, 1);
      expect(await turns()).toEqual([]);
    },
  );

test('WebKit keeps EPUB word selection available while handling gestures', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'webkit');
  await openReader(page, 'epub', false);
  const chapter = page.locator('.reader-epub-pages iframe').first();
  const frame = chapter.contentFrame();
  await expect(frame.locator('p')).toBeVisible();
  const pointAt = (offset) =>
    frame.locator('p').evaluate((p, index) => {
      const doc = p.ownerDocument;
      const word = doc.createRange();
      const text = doc.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode();
      word.setStart(text, index);
      word.setEnd(text, index + 1);
      const rect = word.getBoundingClientRect();
      const offset = doc.defaultView.frameElement.getBoundingClientRect();

      return {
        clientX: offset.x + rect.x + rect.width / 4,
        clientY: offset.y + rect.y + rect.height / 2,
      };
    }, offset);
  const surface = chapter.locator('..').locator('.reader-chapter-touch');
  const touch = async (type, offset) =>
    surface.evaluate(
      (target, { type, point }) => {
        target.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
            touches: type === 'touchend' ? [] : [point],
            changedTouches: [point],
          }),
        );
      },
      { type, point: await pointAt(offset) },
    );
  const highlighted = () =>
    frame.locator('p').evaluate((p) => {
      const highlights = p.ownerDocument.defaultView.CSS.highlights;

      return Array.from(highlights.values())
        .flatMap((ranges) => Array.from(ranges, String))
        .join('')
        .trim();
    });
  await touch('touchstart', 7);
  await expect(page.locator('.reader-selection')).toBeVisible();
  const selected = () =>
    frame.locator('p').evaluate((p) => p.ownerDocument.getSelection().toString().trim());
  expect(await selected()).toBe('книги');
  expect(await highlighted()).toBe('книги');
  await expect(chapter).toBeFocused();
  const left = (await chapter.boundingBox()).x;
  await touch('touchmove', 0);
  expect((await chapter.boundingBox()).x).toBe(left);
  expect(await selected()).toBe('Текст книги');
  expect(await highlighted()).toBe('Текст книги');
  await touch('touchmove', 24);
  await touch('touchend', 24);
  expect(await selected()).toBe('книги для проверки');
  expect(await highlighted()).toBe('книги для проверки');
  await expect(page.locator('.reader-header')).toBeHidden();
  const receivesGestures = async (offset) =>
    surface.evaluate(
      (el, { clientX, clientY }) => document.elementsFromPoint(clientX, clientY).includes(el),
      await pointAt(offset),
    );
  expect(await receivesGestures(6)).toBe(false);
  expect(await receivesGestures(23)).toBe(false);
  expect(await receivesGestures(15)).toBe(true);
  await page.touchscreen.tap(350, 390);
  await expectRenderedPage(page, 'epub', 2);
  await expect.poll(selected).toBe('');
  await expect.poll(highlighted).toBe('');
  await expect(page.locator('.reader-selection')).toBeHidden();
});

for (const format of ['epub', 'pdf'])
  for (const width of [320, 200])
    test(`${format} reader controls fit at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await openReader(page, format, true);
      const content =
        format === 'epub' ? page.locator('.reader-epub-pages') : page.locator('.reader-pdf-pages');
      await expect(
        format === 'epub' ? content.locator('iframe').first() : content.locator('canvas').first(),
      ).toBeVisible();
      await expect(page.locator('.reader-settings-button')).toBeHidden();
      await content.tap({ position: { x: Math.floor(width / 2), y: 100 } });
      await expect(page.locator('.reader-header')).toBeVisible();
      await expect(page.locator('.reader-header strong')).toHaveText(
        'Спроси маму. Как общаться с клиентами и подтвердить правоту своей бизнес-идеи',
      );
      await fits(page.locator('.reader-header'), width);
      for (const control of await page
        .locator(
          '.reader-header a:visible, .reader-header button:visible, .reader-settings-button, .reader-viewer-toolbar button:visible, .reader-viewer-toolbar input:visible, .reader-viewer-toolbar .ant-select:visible',
        )
        .all())
        await fits(control, width);
      if (width === 320) {
        if (format === 'epub') {
          const contents = page.getByRole('combobox', { name: 'Глава' });
          await expect(contents).toHaveAttribute('aria-expanded', 'false');
          await contents.tap();
          await page
            .locator('.ant-select-item-option')
            .getByText('Chapter', { exact: true })
            .click();
        }

        await page.locator('.reader-open-notes').click();
        const notes = page.getByRole('dialog', { name: 'Личные заметки' });
        await expect(notes).toBeVisible();
        await fits(notes, width);
        await fits(notes.locator('textarea'), width);
        await notes.getByRole('button', { name: 'Закрыть' }).click();
        await expect(notes).toBeHidden();
      }
    });

test('publishes a PDF selection and reopens its highlighted location', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.addInitScript(() => {
    localStorage.setItem('language', 'en');
    localStorage.setItem('reader-tour:user', 'seen');
    localStorage.setItem('reader-scroll', 'false');
  });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'user', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/api/reader/book/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/notes')) return route.fulfill({ json: [] });
    if (path.endsWith('/position'))
      return route.fulfill({
        json: { version: 'v1', fileName: 'book.pdf', position: null, positionVersion: 'v1' },
      });
    if (path.endsWith('/file'))
      return route.fulfill({ status: 200, contentType: 'application/pdf', body: pdf() });

    return route.abort();
  });
  await page.route('**/bookNote/add', (route) => route.fulfill({ json: { success: true } }));
  await page.goto('/reader/book');
  const text = page.locator('.reader-pdf-text span').first();
  await expect(text).toHaveText('A selected passage in this book');
  await text.evaluate((span) => {
    const range = document.createRange();
    range.setStart(span.firstChild, 2);
    range.setEnd(span.firstChild, 18);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await page.getByRole('button', { name: 'Действия с выделением' }).click();
  await page.getByRole('button', { name: 'Опубликовать цитату' }).click();
  await expect(page.getByRole('textbox', { name: 'Цитата :' })).toHaveAttribute('readonly', '');
  expect(await page.evaluate(() => window.getSelection().toString())).toBe('');
  const request = page.waitForRequest(
    (req) => req.url().includes('/bookNote/add') && req.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  const payload = (await request).postDataJSON();
  expect(payload.quoteLocation).toBe('pdf:1:2:18');
  await page.goto(
    '/reader/book?' +
      new URLSearchParams({ quoteFileVersion: 'v1', quoteLocation: payload.quoteLocation }),
  );
  await expect
    .poll(() => page.evaluate(() => [...(CSS.highlights.get('reader-quote') ?? [])][0]?.toString()))
    .toBe('selected passage');
});

test('reopens a PDF quote spanning two pages', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 1600 });
  await page.addInitScript(() => {
    localStorage.setItem('language', 'en');
    localStorage.setItem('reader-tour:user', 'seen');
    localStorage.setItem('reader-scroll', 'true');
  });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'user', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/api/reader/book/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/notes')) return route.fulfill({ json: [] });
    if (path.endsWith('/position'))
      return route.fulfill({
        json: { version: 'v1', fileName: 'book.pdf', position: null, positionVersion: 'v1' },
      });
    if (path.endsWith('/file'))
      return route.fulfill({ status: 200, contentType: 'application/pdf', body: pdf() });

    return route.abort();
  });
  await page.route('**/bookNote/add', (route) => route.fulfill({ json: { success: true } }));
  await page.goto('/reader/book');
  const spans = page.locator('.reader-pdf-text span');
  await expect(spans).toHaveCount(2);
  await spans.first().evaluate((first) => {
    const second = document.querySelectorAll('.reader-pdf-text span')[1];
    const range = document.createRange();
    range.setStart(first.firstChild, 2);
    range.setEnd(second.firstChild, 18);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    first.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await page.getByRole('button', { name: 'Действия с выделением' }).click();
  await page.getByRole('button', { name: 'Опубликовать цитату' }).click();
  const request = page.waitForRequest(
    (req) => req.url().includes('/bookNote/add') && req.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  const payload = (await request).postDataJSON();
  expect(payload.quoteLocation).toBe('pdf:1:2:2:18');
  await page.goto(
    '/reader/book?' +
      new URLSearchParams({ quoteFileVersion: 'v1', quoteLocation: payload.quoteLocation }),
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...(CSS.highlights.get('reader-quote') ?? [])].map((range) => range.toString()),
      ),
    )
    .toEqual(['selected passage in this book', 'A selected passage']);
});

test('publishes an EPUB selection and reopens its highlighted location', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.addInitScript(() => {
    localStorage.setItem('language', 'en');
    localStorage.setItem('reader-tour:user', 'seen');
    localStorage.setItem('reader-scroll', 'false');
  });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'user', userName: 'Reader', roles: [] } },
    }),
  );
  const file = await book();
  await page.route('**/api/reader/book/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/notes')) return route.fulfill({ json: [] });
    if (path.endsWith('/position'))
      return route.fulfill({
        json: { version: 'v1', fileName: 'book.epub', position: null, positionVersion: 'v1' },
      });
    if (path.endsWith('/file'))
      return route.fulfill({ status: 200, contentType: 'application/epub+zip', body: file });

    return route.abort();
  });
  await page.route('**/bookNote/add', (route) => route.fulfill({ json: { success: true } }));
  await page.goto('/reader/book');
  const frame = page.frameLocator('.reader-epub-pages iframe').first();
  await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Вперёд', exact: true })).toHaveCount(0);
  await expect(frame.locator('p')).toBeVisible();
  await frame.locator('p').evaluate((p) => {
    const range = p.ownerDocument.createRange();
    const text = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode();
    range.setStart(text, 0);
    range.setEnd(text, 10);
    const selection = p.ownerDocument.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await page.getByRole('button', { name: 'Действия с выделением' }).click();
  await page.getByRole('button', { name: 'Опубликовать цитату' }).click();
  expect(await frame.locator('p').evaluate((p) => p.ownerDocument.getSelection().toString())).toBe(
    '',
  );
  const request = page.waitForRequest(
    (req) => req.url().includes('/bookNote/add') && req.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  const payload = (await request).postDataJSON();
  expect(payload.quoteFileVersion).toBe('v1');
  expect(payload.quoteLocation).toMatch(/^epubcfi\(/);
  await page.goto(
    '/reader/book?' +
      new URLSearchParams({ quoteFileVersion: 'v1', quoteLocation: payload.quoteLocation }),
  );
  await expect(page.locator('.reader-epub-pages iframe').first()).toBeVisible();
  await expect(page.locator('.reader-epub-pages svg .quote-highlight')).toHaveCount(1);
});
