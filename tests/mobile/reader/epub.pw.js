import { test, expect } from '@playwright/test';
import JSZip from 'jszip';
import { book, expectRenderedPage, openReader } from './helpers.js';

test.describe.configure({ mode: 'parallel' });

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

test.describe('desktop reader', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1440, height: 800 } });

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
