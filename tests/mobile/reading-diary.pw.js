import { expect, test } from '@playwright/test';
import { expectRoundedSelection } from './segmented.js';

async function openDiary(page, isMobile, { current = 95, reading = 1, minutes = null } = {}) {
  let goals = { pages: null, minutes, days: null, books: null, timeZone: '' };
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
  if (isMobile)
    await page.addInitScript(() => localStorage.setItem('book-activity-theme', 'light'));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'reader', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/shelves?bookId=book', (route) => route.fulfill({ json: [] }));
  await page.route('**/shelves/layout', (route) =>
    route.fulfill({ json: { shelves: [], order: [] } }),
  );
  await page.route('**/api/reader/timer', (route) => route.fulfill({ status: 204 }));
  await page.route('https://covers.openlibrary.org/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"><rect width="100" height="150" fill="green"/></svg>',
    }),
  );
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
                hasFile: false,
                readingFraction: current / 100,
                timeOfUpdate: timer.bookUpdatedAt,
                book: {
                  id: 'book',
                  title: timer.title,
                  coverUrl: null,
                  hasOpinion: false,
                  averageRating: 0,
                  openLibraryCoverId: 123,
                },
              },
            ],
          },
        },
      },
    }),
  );
  await page.route('**/api/diary/time-zone', (route) => {
    goals.timeZone = route.request().postDataJSON();

    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/diary?activeBookIds=active', (route) => {
    expect(goals.timeZone).toBeTruthy();
    const done = current === 100 || reading > 1;
    const history = [
      { number: 1, started: '2026-12-01', finished: done ? today : null, seconds: done ? 75 : 0 },
    ];
    if (reading > 1) history.unshift({ number: 2, started: today, finished: null, seconds: 0 });

    return route.fulfill({
      json: {
        goals,
        today,
        pages: done ? 5 : 0,
        minutes: done ? 1 : 0,
        days: done ? 3 : 2,
        books: done ? 1 : 0,
        streak: done ? 3 : 2,
        record: 7,
        readToday: done,
        totalBooks: done ? 1 : 0,
        totalReadings: done ? 1 : 0,
        totalSeconds: done ? 75 : 0,
        sessionCount: done ? 1 : 0,
        pagesPerHour: null,
        booksPerHour: done ? 0.2 : null,
        goalHistory: [
          ...(done && goals.minutes ? [{ kind: 'minutes', periodStart: today, target: 1 }] : []),
          ...(done && goals.days ? [{ kind: 'days', periodStart: '2026-12-14', target: 3 }] : []),
          { kind: 'minutes', periodStart: '2026-11-30', target: 15 },
          { kind: 'books', periodStart: '2025-01-01', target: 24 },
        ],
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
    const input = route.request().postDataJSON();
    expect(Object.keys(input).sort()).toEqual(['books', 'days', 'minutes']);
    goals = { ...goals, ...input };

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

  return { click, noOverflow, dialog: page.getByRole('dialog'), bookTitle: timer.title };
}

test('a reader opens the deadline, shelf and review dialogs from My books', async ({
  page,
  isMobile,
}) => {
  const { click, dialog, bookTitle } = await openDiary(page, isMobile);
  const cover = page.getByRole('img', { name: bookTitle, exact: true });
  const title = page.getByRole('heading', { name: bookTitle, exact: true });
  await expect(cover).toHaveAttribute('aria-busy', 'false');
  const imageBox = await cover.boundingBox();
  const titleBox = await title.boundingBox();
  if (isMobile) expect(imageBox.x + imageBox.width).toBeLessThanOrEqual(titleBox.x);
  else expect(imageBox.y + imageBox.height).toBeLessThanOrEqual(titleBox.y);

  await expect(page.getByText(/Для прогноза нужно/)).toHaveCount(0);
  await click('Другие действия с книгой');
  await page.getByRole('menuitem', { name: 'Закончить к дате' }).click();
  await expect(dialog.getByText(/Для прогноза нужно/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(dialog).toBeHidden();
  await click('Другие действия с книгой');
  await page.getByRole('menuitem', { name: 'Выбрать полки' }).press('Enter');
  await expect(dialog.getByLabel('Название полки')).toBeVisible();
  await dialog.getByRole('button', { name: 'Закрыть' }).last().click();
  await expect(dialog).toBeHidden();
  await click('Другие действия с книгой');
  await page.getByRole('menuitem', { name: 'Добавить отзыв' }).press('Enter');
  await expect(dialog.getByRole('textbox')).toBeVisible();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(dialog).toBeHidden();
});

test('a reader sets a goal and reaches it from My books without losing it on reread', async ({
  page,
  isMobile,
}) => {
  const { click, dialog, noOverflow } = await openDiary(page, isMobile);
  const achievements = page.getByRole('region', { name: 'Достижения за серию' });
  await expect(achievements.getByText('Значок «Первая искра»')).toBeVisible();
  await noOverflow();
  await click('Выбрать цель');
  await expect(dialog.getByRole('combobox')).toHaveCount(0);
  await expect(dialog.getByRole('checkbox')).toHaveCount(3);
  await expect(dialog.getByText('За 365 дней · 30 ч 25 мин')).toBeVisible();
  await dialog.getByRole('spinbutton', { name: 'Минут в день' }).fill('1');
  await expect(dialog.getByText('За 365 дней · 6 ч 5 мин')).toBeVisible();
  await click('Сохранить');
  await expect(page.getByText(/Ещё 1 минута/)).toBeVisible();
  await click('Запустить таймер чтения');
  const buttons = page.getByRole('button', { name: /Таймер чтения · Морской волк/ });
  await expect(buttons.first()).toBeVisible();
  await noOverflow();
  await buttons.first().click();
  await dialog.getByLabel('Текущая страница').fill('100');
  await click('Завершить сеанс');
  const panel = page.getByRole('region', { name: 'Мои цели' });
  await expect(panel.getByText('Цель выполнена!')).toBeVisible();
  await expect(panel.getByText(/Первая искра/)).toHaveCount(0);
  await expect(achievements.getByText(/3 дня подряд/)).toBeVisible();
  await expect(achievements.getByText('Вы достигли рубежа «Первая искра»!')).toBeVisible();
  await click('Другие действия с книгой');
  await page.getByRole('menuitem', { name: 'Перечитать' }).click();
  await expect(dialog.locator(':focus')).toBeAttached();
  await click('Начать заново');
  await expect(page.getByText(/Прочтение № 2/)).toBeVisible();
  await expect(panel.getByText('Цель выполнена!')).toBeVisible();
  await noOverflow();
  await expect(page.getByRole('button', { name: 'Перечитать' })).toHaveCount(0);
  await click('Другие действия с книгой');
  await expect(page.getByRole('menuitem', { name: 'Перечитать' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'История чтения' }).click();
  await expect(dialog.getByText(/Прочтение № 1/)).toBeVisible();
  await expect(dialog.locator(':focus')).toBeAttached();
  await dialog.getByRole('button', { name: 'Закрыть' }).click();
  await expect(dialog).toBeHidden();
});

test('a reader edits goals and reviews daily, weekly and annual history', async ({
  page,
  isMobile,
}) => {
  const { click, dialog, noOverflow } = await openDiary(page, isMobile, {
    current: 0,
    reading: 2,
    minutes: 1,
  });
  const panel = page.getByRole('region', { name: 'Мои цели' });
  await click('Изменить цели');
  for (const name of ['Дней чтения в неделю', 'Разных книг за год']) {
    await dialog.getByRole('checkbox', { name }).check();
  }

  await expect(dialog.getByText(/≈ 1 книга в вашем темпе/)).toBeVisible();
  await expect(dialog.getByText('За 52 недели · 156 дней чтения')).toBeVisible();
  await expect(dialog.getByText('В среднем за месяц · 1 книга')).toBeVisible();
  // Wait for the dialog to stop moving before comparing positions across frames.
  await dialog.scrollIntoViewIfNeeded();
  const fields = await dialog.getByRole('spinbutton').all();
  for (const [i, field] of fields.entries()) {
    const input = await field.boundingBox();
    const box = await dialog.getByRole('checkbox').nth(i).boundingBox();
    expect(box.y).toBeLessThan(input.y + input.height);
    expect(input.y).toBeLessThan(box.y + box.height);
  }

  await noOverflow();
  await click('Сохранить');
  await expect(panel.getByRole('progressbar')).toHaveCount(3);
  await expect(panel.getByText('Цель выполнена!')).toHaveCount(2);
  await expect(panel.getByText('Ещё 11 книг')).toBeVisible();
  const heading = await panel.getByRole('heading').boundingBox();
  const historyButton = await panel.getByRole('button', { name: 'История целей' }).boundingBox();
  expect(historyButton.y).toBeLessThan(heading.y + heading.height);
  await click('История целей');
  const period = dialog.getByRole('radiogroup', { name: 'История целей' });
  await expectRoundedSelection(period, 'Дни');
  await expect(dialog.getByText(/Первые шаги.*2 из 7 дней/)).toBeVisible();
  await expect(dialog.getByText(/декабрь 2026.*1 день/)).toBeVisible();
  await expect(dialog.getByText('1 минута')).toBeVisible();
  await noOverflow();
  await click('Предыдущий месяц');
  await expect(dialog.getByText('15 минут')).toBeVisible();
  await click('Следующий месяц');
  await expect(dialog.getByText('1 минута')).toBeVisible();
  await dialog.getByText('Недели').click();
  await expect(dialog.getByText('3 дня')).toBeVisible();
  await dialog.getByText('Годы').click();
  await expectRoundedSelection(period, 'Годы');
  await expect(dialog.getByText('24 книги')).toBeVisible();
  await noOverflow();
});
