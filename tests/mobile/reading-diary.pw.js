import { expect, test } from '@playwright/test';

test('a reader sets a goal and reaches it from My books without losing it on reread', async ({
  page,
  isMobile,
}) => {
  let current = 95;
  let reading = 1;
  let goals = { pages: null, minutes: null, days: null, books: null, timeZone: '' };
  const today = '2026-12-17';
  const empty = { totalCount: 0, items: [] };
  const timer = {
    id: 'session',
    version: 1,
    activeBookId: 'active',
    title: 'Морской волк',
    elapsedSeconds: 75,
    paused: false,
    progress: 0.95,
    startProgress: 0.9,
    paperPageCount: 100,
    bookUpdatedAt: '2026-12-17T01:00:00Z',
  };
  await page.emulateMedia({ colorScheme: isMobile ? 'light' : 'dark' });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'reader', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/api/reader/timer', (route) => route.fulfill({ status: 204 }));
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          notifications: empty,
          bookNotes: empty,
          quotes: empty,
          activeBooks: {
            totalCount: 1,
            items: [
              {
                id: 'active',
                paperPageCount: 100,
                readingFraction: current / 100,
                timeOfUpdate: timer.bookUpdatedAt,
                book: {
                  id: 'book',
                  title: timer.title,
                  imageDataBase64: null,
                  hasOpinion: false,
                  averageRating: 0,
                  openLibraryCoverId: null,
                },
              },
            ],
          },
        },
      },
    }),
  );
  await page.route('**/api/diary', (route) => {
    const done = current === 100 || reading > 1;
    const history = [
      { number: 1, started: '2026-12-01', finished: done ? today : null, seconds: 12 },
    ];
    if (reading > 1) history.unshift({ number: 2, started: today, finished: null, seconds: 0 });

    return route.fulfill({
      json: {
        goals,
        today,
        pages: done ? 5 : 0,
        minutes: 0,
        days: done ? 3 : 2,
        books: done ? 1 : 0,
        streak: done ? 3 : 2,
        record: 7,
        readToday: done,
        totalBooks: 0,
        totalReadings: 0,
        totalSeconds: 0,
        sessionCount: 0,
        pagesPerHour: null,
        entries: [
          {
            activeBookId: 'active',
            number: reading,
            pageCount: 100,
            forecast: null,
            dailyFraction: null,
            deadline: null,
            history,
          },
        ],
      },
    });
  });
  await page.route('**/api/diary/goals', (route) => {
    goals = route.request().postDataJSON();

    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/diary/active/reread', (route) => {
    expect(route.request().postDataJSON()).toBe(1);
    reading++;
    current = 0;

    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/reader/timer/start/active', (route) => route.fulfill({ json: timer }));
  await page.route('**/api/reader/timer/session/finish?*', (route) => {
    current = Number(new URL(route.request().url()).searchParams.get('currentPage'));

    return route.fulfill({ json: { ...timer, progress: 1 } });
  });
  await page.goto('/activeBooks');
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const noOverflow = async () => {
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
  };

  await click('Выбрать цель');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { name: 'Минут в день' }).uncheck();
  await dialog.getByRole('checkbox', { name: 'Страниц в день' }).check();
  await click('Сохранить');
  await expect(page.getByText(/Осталось страниц · 5/)).toBeVisible();
  await click('Запустить таймер чтения');
  const buttons = page.getByRole('button', { name: /Таймер чтения · Морской волк/ });
  await expect(buttons.first()).toBeVisible();
  await noOverflow();
  await buttons.first().click();
  await dialog.getByLabel('Текущая страница').fill('100');
  await click('Завершить сеанс');
  const panel = page.getByRole('region', { name: 'Мои цели' });
  await expect(panel.getByText('Цель выполнена!')).toBeVisible();
  await expect(panel.getByText(/Серия чтения · 3 дня/)).toBeVisible();
  await click('Перечитать');
  await click('Начать заново');
  await expect(page.getByText(/Прочтение № 2/)).toBeVisible();
  await expect(panel.getByText('Цель выполнена!')).toBeVisible();
  await noOverflow();
  await expect(page.getByRole('button', { name: 'Перечитать' })).toHaveCount(0);
  await click('История чтения');
  await expect(dialog.getByText(/Прочтение № 1/)).toBeVisible();
});
