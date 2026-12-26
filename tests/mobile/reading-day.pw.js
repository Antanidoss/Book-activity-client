import { devices, expect, test } from '@playwright/test';
import { mockReaderDna } from './dna.js';

test.use({
  userAgent: async ({ isMobile }, use) => {
    await use(isMobile ? devices['iPhone 13'].userAgent : undefined);
  },
});

test('reading day shows covers, handles long titles and returns focus to the calendar', async ({
  page,
  isMobile,
}) => {
  const year = 2026;
  const date = `11-12-${year}`;
  const reader = { id: 'me', userName: 'Reader', roles: [] };
  const empty = { items: [], totalCount: 0 };
  const books = [
    { bookId: 'a', bookTitle: 'Мессия Дюны ; Дети Дюны', progress: 48.9 },
    { bookId: 'b', bookTitle: 'Пятьдесят оттенков свободы', progress: 83.6 },
  ];
  await page.emulateMedia({ colorScheme: isMobile ? 'light' : 'dark' });
  await mockReaderDna(page);
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: reader } }),
  );
  await page.route('**/api/feed/posts/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/achievements/me', (route) =>
    route.fulfill({ json: { earnedIds: [], featuredIds: [] } }),
  );
  await page.route('**/graphql', (route) => {
    const { operationName, variables } = route.request().postDataJSON();
    if (operationName === 'BookCovers') {
      expect(variables.filter.id.in).toEqual(['a', 'b']);
      const items = [{ id: 'b', openLibraryCoverId: 42, coverUrl: null }];

      return route.fulfill({ json: { data: { books: { items } } } });
    }

    return route.fulfill({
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
    });
  });
  await page.route('https://covers.openlibrary.org/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="75"><rect width="50" height="75" fill="teal"/></svg>',
    }),
  );
  await page.route('**/activeBookStatistic/getActiveBooksStatic?**', (route) =>
    route.fulfill({
      json: { today: '2026-12-26', readingProgressCalendar: [{ date, progress: 132.5 }] },
    }),
  );
  const details = '**/activeBookStatistic/getActiveBooksStatisticByDay?**';
  await page.route(details, (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto('/profile');
  const day = page.locator(`[data-date="${date}"] button`);
  await day.focus();
  await day.press('Enter');
  const dialog = page.getByRole('dialog', { name: /Чтение за день/ });
  const retry = dialog.getByRole('button', { name: 'Повторить' });
  await expect(retry).toBeVisible();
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
  await expect(eleventh).toHaveCSS('height', '44px');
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
