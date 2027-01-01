import { test, expect } from '@playwright/test';
import { expectRenderedPage, fits, openReader, pdf } from './helpers.js';

test.describe.configure({ mode: 'parallel' });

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
