import { devices, expect, test } from '@playwright/test';
import { mockReaderDna } from './dna.js';

test.use({
  userAgent: async ({ isMobile }, use) => {
    await use(isMobile ? devices['iPhone 13'].userAgent : undefined);
  },
});

const year = 2026;
const date = `11-12-${year}`;

async function mockReadingCalendar(page, today = '2026-12-26') {
  await page.route('**/activeBookStatistic/getActiveBooksStatic?**', (route) =>
    route.fulfill({
      json: { today, readingProgressCalendar: [{ date, progress: 132.5 }] },
    }),
  );
}

test.beforeEach(async ({ page, isMobile }) => {
  const reader = { id: 'me', userName: 'Reader', roles: [] };
  const empty = { items: [], totalCount: 0 };
  if (isMobile)
    await page.addInitScript(() => localStorage.setItem('book-activity-theme', 'light'));
  await mockReaderDna(page);
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: reader } }),
  );
  await page.route('**/api/feed/posts/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/achievements/me', (route) =>
    route.fulfill({ json: { earnedIds: [], featuredIds: [] } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          notifications: empty,
          quotes: empty,
          reading: empty,
          finished: empty,
          wanted: empty,
          userById: { ...reader, subscribersCount: 0, subscriptionsCount: 0, activeBooks: [] },
        },
      },
    }),
  );
  await page.clock.setFixedTime(new Date('2027-01-01T12:00:00Z'));
});

test('monthly reading card previews and exports the chosen book as a story', async ({
  page,
  isMobile,
}, testInfo) => {
  await mockReadingCalendar(page);
  await page.route('**/api/diary/month?month=2026-12-01', (route) =>
    route.fulfill({
      json: {
        books: 5,
        pages: 1847,
        incompletePages: false,
        days: 23,
        streak: 12,
        titles: ['Цветы для Элджернона', 'Дюна'.repeat(25)],
      },
    }),
  );
  await page.addInitScript((mobile) => {
    Object.defineProperty(navigator, 'canShare', {
      value: (data) => mobile && Object.keys(data).join() === 'files',
    });
    Object.defineProperty(navigator, 'share', {
      value: async (data) => {
        const [file] = data.files;
        document.title = [Object.keys(data), data.files.length, file.name, file.type].join(' ');
        throw new DOMException('Cancelled', 'AbortError');
      },
    });
  }, isMobile);
  await page.goto('/statistic');
  const intro = page.getByRole('region', { name: 'Мой месяц в книгах' });
  await expect(intro.getByText('Пример')).toBeVisible();
  await expect
    .poll(() => intro.getByRole('img').evaluate((img) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expect(intro.getByText(/книги, страницы и дни чтения/i)).toBeVisible();
  expect(await intro.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  if (!isMobile) {
    await page.setViewportSize({ width: 1024, height: 800 });
    expect(await intro.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }

  await intro.getByRole('button', { name: 'Посмотреть карточку' }).click();
  const dialog = page.getByRole('dialog', { name: 'Мой месяц в книгах' });
  const image = dialog.getByRole('img', {
    name: /Мой декабрь в книгах.*5 книг.*1.847 страниц.*23 дня чтения.*12 дней подряд/,
  });
  await expect(image).toBeVisible();
  await expect(image).not.toHaveAttribute('alt', /Дюна|Элджернона/);
  await dialog.getByRole('combobox', { name: 'Любимая книга' }).click();
  await page.getByTitle('Цветы для Элджернона').click();
  await expect(image).toHaveAttribute('alt', /Цветы для Элджернона/);
  await expect(image).toHaveJSProperty('naturalWidth', 1080);
  await expect(image).toHaveJSProperty('naturalHeight', 1920);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(dialog.getByText('Создать историю в Telegram')).toHaveCount(0);
  const send = dialog.getByRole('button', { name: 'Поделиться карточкой' });
  if (isMobile) {
    await send.click();
    await expect(page).toHaveTitle('files 1 book-activity-2026-12.png image/png');
    await expect(dialog.getByRole('alert')).toHaveCount(0);
  } else {
    await expect(send).toHaveCount(0);
  }

  const download = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Скачать PNG' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('book-activity-2026-12.png');
  await file.saveAs(testInfo.outputPath(file.suggestedFilename()));
  await dialog.getByTitle('Цветы для Элджернона').click();
  await page.getByTitle('Дюна'.repeat(25)).click();
  await expect(image).toHaveAttribute('alt', /Дюна/);
  await expect(image).toHaveJSProperty('naturalHeight', 1920);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('Telegram opens the story editor only on request with the selected PNG', async ({
  page,
  isMobile,
}) => {
  await mockReadingCalendar(page);
  await page.addInitScript((supported) => {
    window.Telegram = {
      WebApp: {
        initData: 'hash=test',
        isVersionAtLeast: (version) => supported && version === '7.8',
        shareToStory: (...args) => {
          window.storyArgs = args;
        },
      },
    };
  }, isMobile);
  await page.route('**/user/telegram/login', (route) => route.fulfill({ json: { linked: true } }));
  await page.route('**/api/diary/month?month=2026-12-01', (route) =>
    route.fulfill({ json: { books: 1, pages: 42, days: 2, streak: 2, titles: ['Дюна'] } }),
  );
  const key = 'f1768a8e-0502-4301-a70f-737633a13944';
  const uploads = [];
  await page.route('**/api/diary/month/story', (route) => {
    uploads.push(route.request());

    return route.fulfill(uploads.length === 1 ? { status: 503 } : { json: { key } });
  });
  await page.goto('/profile?tab=statistics');
  await page.getByRole('button', { name: 'Посмотреть карточку' }).click();
  const dialog = page.getByRole('dialog', { name: 'Мой месяц в книгах' });
  await dialog.getByRole('combobox', { name: 'Любимая книга' }).click();
  await page.getByTitle('Дюна').click();
  const preview = dialog.getByAltText(/Любимая книга.*Дюна/);
  await expect(preview).toBeVisible();
  const story = dialog.getByRole('button', { name: 'Создать историю в Telegram' });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(uploads).toHaveLength(0);
  if (!isMobile) {
    await expect(story).toHaveCount(0);

    return;
  }

  await story.click();
  await expect(dialog.getByRole('alert')).toContainText('Скачайте PNG');
  expect(await page.evaluate(() => window.storyArgs)).toBeUndefined();
  await story.click();
  const url = new URL(uploads[0].url() + '.png?key=' + key);
  await expect.poll(() => page.evaluate(() => window.storyArgs)).toEqual([url.href]);
  expect(uploads).toHaveLength(2);
  const png = await preview.evaluate(async (img) => {
    const blob = await (await fetch(img.src)).blob();

    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
    });
  });
  expect(uploads[1].postDataBuffer().includes(Buffer.from(png, 'base64'))).toBe(true);
  await expect(dialog.getByRole('alert')).toHaveCount(0);

  const path = '**/api/diary/month/story';
  const aborted = page.waitForEvent(
    'requestfailed',
    (request) => request.url() === uploads[0].url(),
  );
  await page.route(path, () => {});
  const pending = page.waitForRequest(path);
  await story.click();
  await pending;
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await aborted;
});

test('monthly reading card retries and clears the previous result on month change', async ({
  page,
}) => {
  await mockReadingCalendar(page, '2027-01-01');
  const current = '**/api/diary/month?month=2027-01-01';
  await page.route(current, (route) => route.fulfill({ status: 503 }));
  await page.goto('/profile?tab=statistics');
  await page.getByRole('button', { name: 'Посмотреть карточку' }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Мой месяц в книгах' });
  await expect(dialog.getByRole('alert')).toHaveText('Не удалось загрузить итоги месяца.');
  await page.route(current, (route) =>
    route.fulfill({
      json: { books: 1, pages: 21, incompletePages: true, days: 1, streak: 1, titles: ['Дюна'] },
    }),
  );
  await dialog.getByRole('button', { name: 'Повторить' }).click();
  await expect(
    dialog.getByAltText(/1 книга прочитана.*21\+ страница.*1 день чтения/),
  ).toBeVisible();
  await page.route('**/api/diary/month?month=2026-12-01', (route) =>
    route.fulfill({
      json: { books: 0, pages: 0, incompletePages: false, days: 0, streak: 0, titles: [] },
    }),
  );
  await dialog.getByTitle(/январь 2027/).click();
  await page.getByTitle(/декабрь 2026/).click();
  await expect(dialog.getByRole('status')).toContainText('нет записей');
  await expect(dialog.getByText('Скачать PNG')).toHaveCount(0);
});

test('reading day shows covers, handles long titles and returns focus to the calendar', async ({
  page,
  isMobile,
}) => {
  const books = [
    { bookId: 'a', bookTitle: 'Мессия Дюны ; Дети Дюны', progress: 48.9 },
    { bookId: 'b', bookTitle: 'Пятьдесят оттенков свободы', progress: 83.6 },
  ];
  if (!isMobile) await page.setViewportSize({ width: 1680, height: 800 });
  await page.route('**/graphql', (route) => {
    const { operationName, variables } = route.request().postDataJSON();
    if (operationName !== 'BookCovers') return route.fallback();

    expect(variables.filter.id.in).toEqual(['a', 'b']);
    const items = [{ id: 'b', openLibraryCoverId: 42, coverUrl: null }];

    return route.fulfill({ json: { data: { books: { items } } } });
  });
  await page.route('https://covers.openlibrary.org/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="75"><rect width="50" height="75" fill="teal"/></svg>',
    }),
  );
  await mockReadingCalendar(page);
  const details = '**/activeBookStatistic/getActiveBooksStatisticByDay?**';
  await page.route(details, (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto('/profile?tab=statistics');
  const scroller = page.locator('#calendarStatistics-table').locator('..');
  const day = page.locator(`[data-date="${date}"] button`);
  await expect(day).toBeVisible();

  const expectedScroll = await scroller.evaluate((el) => Math.max(0, el.scrollLeft - 24));
  await scroller.hover();
  await page.mouse.wheel(-24, 0);
  await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeCloseTo(expectedScroll, 0);
  const manualScroll = await scroller.evaluate((el) => el.scrollLeft);
  await day.focus();
  await day.press('Enter');
  const dialog = page.getByRole('dialog', { name: /Чтение за день/ });
  const retry = dialog.getByRole('button', { name: 'Повторить' });
  await expect(retry).toBeVisible();
  await expect(scroller).toHaveJSProperty('scrollLeft', manualScroll);
  await page.route(details, (route) => route.fulfill({ json: { success: true, result: books } }));
  await retry.press('Enter');
  await expect(dialog.getByText('132,5 п. п.')).toBeVisible();
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  const link = dialog.getByRole('link', { name: /Пятьдесят/ });
  await expect(link.locator('img')).toHaveAttribute('src', /42-M.jpg/);
  await expect(dialog).toHaveCSS('opacity', '1');
  await expect(dialog.getByText('83,6%')).toBeInViewport({ ratio: 1 });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const help = dialog.getByRole('button', { name: 'Прогресс за день в процентных пунктах' });
  if (isMobile) await help.tap();
  else await help.focus();
  await expect(page.getByRole('tooltip').filter({ hasText: 'Сумма по всем книгам' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(day).toBeFocused();

  const dateTooltip = page.getByRole('tooltip').filter({ hasText: `11.12.${year}` });
  if (isMobile) {
    await day.tap();
  } else {
    await day.hover();
    await expect(dateTooltip).toBeVisible();
    await day.click();
  }

  await expect(dialog.getByText('132,5 п. п.')).toBeVisible();
  // Ant Design moves focus after the opening animation, even when opacity is already 1.
  await expect(dialog.locator(':focus')).toBeAttached();
  await expect(dateTooltip).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.route(details, (route) => {
    const selected = new URL(route.request().url()).searchParams.get('day');

    return route.fulfill({
      json: { success: true, result: selected === '12.11.2026' ? books : [] },
    });
  });
  const open = page.getByRole('button', { name: 'Календарь', exact: true });
  await open.click();
  const calendar = page.getByRole('dialog', { name: 'Календарь чтения' });
  await expect(calendar.getByText('За этот день нет записей о чтении')).toBeVisible();
  const eleventh = calendar.getByRole('button', { name: /11 декабря 2026.*чтении/ });
  await expect.poll(async () => (await eleventh.boundingBox())?.height).toBeCloseTo(44, 1);
  if (isMobile) await eleventh.tap();
  else await eleventh.click();
  await expect(calendar.getByText('132,5 п. п.')).toBeVisible();
  await expect(calendar.getByRole('link', { name: /Мессия Дюны/ })).toBeInViewport({ ratio: 1 });
  await expect(eleventh).toHaveAttribute('aria-pressed', 'true');
  await expect(calendar).toHaveCSS('opacity', '1');
  if (isMobile) {
    await expect
      .poll(() => calendar.evaluate((el) => Math.round(el.getBoundingClientRect().bottom)))
      .toBe(page.viewportSize().height);
  }

  expect(await calendar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await calendar.getByRole('button', { name: 'Сегодня' }).click();
  await expect(calendar.getByText('За этот день нет записей о чтении')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
});

test('narrow calendar loads weeks on scroll and keeps keyboard access across the year', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await mockReadingCalendar(page);
  await page.goto('/profile?tab=statistics');
  const table = page.locator('#calendarStatistics-table');
  const scroller = table.locator('..');
  const day = (date) => table.locator(`[data-date="${date}-2026"] button`);
  await scroller.scrollIntoViewIfNeeded();
  await expect(day('11-12')).toBeInViewport();
  expect(await table.locator('*').count()).toBeLessThan(400);
  expect(await table.locator('button').count()).toBeLessThan(180);
  await expect(day('15-06')).not.toBeAttached();
  const width = await scroller.evaluate((el) => el.scrollWidth);
  await scroller.hover();
  await page.mouse.wheel(
    await scroller.evaluate((el) => -(el.scrollWidth - el.clientWidth) / 2),
    0,
  );
  await expect(day('15-06')).toBeInViewport();
  await expect(day('11-12')).not.toBeAttached();
  await expect(scroller).toHaveJSProperty('scrollWidth', width);

  await day('15-06').focus();
  await scroller.evaluate((el) => {
    el.scrollLeft = 0;
  });
  await expect(day('12-01')).toBeInViewport();
  await expect(day('15-06')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(day('22-06')).toBeFocused();
  await expect(day('22-06')).toBeInViewport();
  await day('28-12').press('Tab');
  await expect(day('06-01')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(day('28-12')).toBeFocused();
});

test('calendar restores focus when the day moves offscreen while its dialog is open', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1680, height: 800 });
  await mockReadingCalendar(page);
  await page.route('**/activeBookStatistic/getActiveBooksStatisticByDay?**', (route) =>
    route.fulfill({ json: { success: true, result: [] } }),
  );
  await page.goto('/profile?tab=statistics');
  const day = page.locator('[data-date="15-06-2026"] button');
  await day.press('Enter');
  const dialog = page.getByRole('dialog', { name: /Чтение за день/ });
  await expect(dialog.locator(':focus')).toBeAttached();
  await page
    .locator('#calendarStatistics-table')
    .locator('..')
    .evaluate((el) => {
      el.style.maxWidth = '250px';
    });
  await expect(page.locator('[data-date="16-06-2026"] button')).not.toBeAttached();
  await page.keyboard.press('Escape');
  await expect(day).toBeFocused();
});

test('calendar keeps the current month visible on resize until manually scrolled', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await mockReadingCalendar(page, '2026-06-15');
  await page.goto('/profile?tab=statistics');

  const table = page.locator('#calendarStatistics-table');
  const scroller = table.locator('..');
  const scrollLeft = () => scroller.evaluate((el) => el.scrollLeft);
  const waitForRender = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  const isOverflowing = () => scroller.evaluate((el) => el.scrollWidth > el.clientWidth);
  const expectMonthVisible = async (label, month, lastDay) => {
    await expect(async () => {
      const bounds = await scroller.boundingBox();
      const weekday = await table.locator('tbody th').first().boundingBox();
      for (const cell of [
        table.getByText(label, { exact: true }),
        table.locator(`[data-date="01-${month}-${year}"]`),
        table.locator(`[data-date="${lastDay}-${month}-${year}"]`),
      ]) {
        const box = await cell.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(weekday.x + weekday.width - 1);
        expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
      }
    }).toPass({ timeout: 3000 });
  };

  await expect(table).toBeVisible();
  expect(await isOverflowing()).toBe(true);
  await expectMonthVisible('июн', '06', 30);

  await mockReadingCalendar(page);
  await page.reload();
  await expect(table).toBeVisible();
  await expectMonthVisible('дек', '12', 31);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(table.locator(`[data-date="${date}"] button`)).not.toBeFocused();

  await test.step('keeps December visible when the grid fits, overflows and narrows again', async () => {
    // Both layouts can happen before the browser delivers a single resize notification.
    await scroller.evaluate((el) => {
      el.style.width = '1000px';
      void el.clientWidth;
      el.style.width = '245px';
    });
    await expectMonthVisible('дек', '12', 31);
    await scroller.evaluate((el) => el.style.removeProperty('width'));
    await expectMonthVisible('дек', '12', 31);
    await scroller.evaluate((el) => {
      el.style.width = '1000px';
      void el.clientWidth;
      el.style.removeProperty('width');
    });
    await waitForRender();
    await expectMonthVisible('дек', '12', 31);

    await page.setViewportSize({ width: 1680, height: 800 });
    expect(await isOverflowing()).toBe(false);
    await expect(scroller).toHaveJSProperty('scrollLeft', 0);
    await expect(table.locator('button')).toHaveCount(365);

    await page.setViewportSize({ width: 700, height: 800 });
    expect(await isOverflowing()).toBe(true);
    await expectMonthVisible('дек', '12', 31);
    const intermediateScrollLeft = await scrollLeft();

    await page.setViewportSize({ width: 320, height: 800 });
    await expectMonthVisible('дек', '12', 31);
    expect(await scrollLeft()).toBeGreaterThan(intermediateScrollLeft);

    await page.setViewportSize({ width: 700, height: 800 });
    await expectMonthVisible('дек', '12', 31);
    await expect(scroller).toHaveJSProperty('scrollLeft', intermediateScrollLeft);

    await page.setViewportSize({ width: 320, height: 800 });
    await expectMonthVisible('дек', '12', 31);
  });

  await test.step('preserves manual positions on resize', async () => {
    for (const [position, width] of [
      [0, 360],
      [24, 320],
    ]) {
      await scroller.hover();
      await page.mouse.wheel(position - (await scrollLeft()), 0);
      // Fractional display scaling rounds the wheel delta to physical pixels.
      await expect.poll(scrollLeft).toBeCloseTo(position, 0);
      const manualScroll = await scrollLeft();
      await page.setViewportSize({ width, height: 800 });
      await waitForRender();
      await expect(scroller).toHaveJSProperty('scrollLeft', manualScroll);
    }

    await page.setViewportSize({ width: 1680, height: 800 });
    await expect(table.locator('button')).toHaveCount(365);
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(table.locator('[data-date="15-06-2026"]')).not.toBeAttached();
  });

  await test.step('resets positioning when the selected year changes', async () => {
    const yearSelect = page.getByRole('combobox', { name: 'Год' });
    const expectActiveYear = async (value) => {
      const option = page.getByRole('option', { name: String(value), exact: true });
      await expect(yearSelect).toHaveAttribute(
        'aria-activedescendant',
        await option.getAttribute('id'),
      );
    };

    const selectAdjacentYear = async (selectedYear, direction, nextYear) => {
      await yearSelect.press('Enter');
      await expect(yearSelect).toHaveAttribute('aria-expanded', 'true');
      // Ant Select restores the selected option asynchronously after opening.
      await waitForRender();
      await expectActiveYear(selectedYear);
      await yearSelect.press(direction);
      await expectActiveYear(nextYear);
      await yearSelect.press('Enter');
    };

    await selectAdjacentYear(year, 'ArrowDown', year - 1);
    await expect(table.locator(`[data-date="01-01-${year - 1}"]`)).toBeVisible();
    await expect(scroller).toHaveJSProperty('scrollLeft', 0);

    await selectAdjacentYear(year - 1, 'ArrowUp', year);
    await expect(table.locator(`[data-date="${date}"] button`)).toBeVisible();
    await expectMonthVisible('дек', '12', 31);
  });
});
