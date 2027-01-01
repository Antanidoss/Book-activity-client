import { test, expect } from '@playwright/test';
import { book, expectRenderedPage, fits, openReader } from './helpers.js';

test.describe.configure({ mode: 'parallel' });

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

test.describe('desktop reader', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1440, height: 800 } });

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

        const openNotes = page.getByRole('button', { name: 'Посмотреть личные заметки' });
        await expect(openNotes.locator('.ant-btn-icon')).toBeVisible();
        const label = openNotes.getByText('Посмотреть личные заметки');
        await expect(label).toBeAttached();
        await expect(label).toBeHidden();
        await openNotes.click();
        const notes = page.getByRole('dialog', { name: 'Личные заметки' });
        await expect(notes).toBeVisible();
        await fits(notes, width);
        await fits(notes.locator('textarea'), width);
        await notes.getByRole('button', { name: 'Закрыть' }).click();
        await expect(notes).toBeHidden();
      }
    });
