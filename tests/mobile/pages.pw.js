import { test, expect } from '@playwright/test';
import { mockReaderDna } from './dna.js';

const reader = {
  __typename: 'AppUser',
  id: '00000000-0000-0000-0000-000000000002',
  firstName: 'Анна',
  lastName: 'Смирнова',
  userName: 'annareads',
  isSubscribed: false,
  avatarDataBase64: null,
  subscribersCount: 42,
  completedBookCount: 25,
  bookOpinionCount: 4,
};

const readerPick = {
  readerId: reader.id,
  match: 92,
  commonCount: 14,
  similarRatings: 11,
  mutualCount: 0,
  sharedCategory: 'Фантастика',
  progress: 41,
  myProgress: 45,
  books: ['Дюна', '1984', 'Цветы для Элджернона'].map((title, id) => ({
    book: { id, title, coverUrl: null, openLibraryCoverId: null },
    grade: 5,
    myGrade: 4,
  })),
};

const popularReader = {
  ...reader,
  id: '00000000-0000-0000-0000-000000000003',
  firstName: null,
  lastName: null,
  userName: 'user_0123456789abcdef0123456789abcdef',
};

const pages = [
  ['/books', 'Подборки'],
  ['/login', 'С возвращением'],
  ['/registration', 'Создайте профиль читателя'],
  ['/activeBooks', 'Мои цели'],
  ['/users', 'Читатели'],
  ['/book?bookId=00000000-0000-0000-0000-000000000001', 'Книга не найдена.'],
  ['/profile', 'Reader'],
  ['/settings', 'Настройки'],
];

for (const [path, heading] of pages) {
  test(`${path} remains usable on mobile`, async ({ page }) => {
    await mockReaderDna(page);
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({
        json: {
          success: true,
          result: ['/login', '/registration'].includes(path)
            ? null
            : { id: '00000000-0000-0000-0000-000000000001', userName: 'Reader', roles: [] },
        },
      }),
    );
    await page.route('**/api/feed/posts/**', (route) => route.fulfill({ json: [] }));
    await page.route('**/graphql', (route) =>
      route.fulfill({
        json: {
          data: {
            books: { items: [], totalCount: 0 },
            libraryPicks: [],
            readerPicksPage: {
              readers: [reader],
              sections: [
                { kind: 'SIMILAR', items: [readerPick] },
                { kind: 'TOGETHER', items: [readerPick] },
              ],
            },
            activeBooks: { items: [], totalCount: 0 },
            users: { items: [popularReader], totalCount: 1 },
            notifications: { items: [], totalCount: 0 },
            quotes: { items: [], totalCount: 0 },
            profileReviews: {
              totalCount: 1,
              items: [
                {
                  id: 'review',
                  grade: 3,
                  description: '',
                  bookId: 'book',
                  bookTitle: 'Алая чума',
                  bookCoverUrl: null,
                  bookOpenLibraryCoverId: null,
                },
              ],
            },
            bookNotes: { items: [] },
            reading: { items: [], totalCount: 0 },
            finished: { items: [], totalCount: 0 },
            wanted: { items: [], totalCount: 0 },
            bookById: [],
            categories: { items: [], totalCount: 0 },
            authors: { items: [], totalCount: 0 },
            userById: {
              id: '00000000-0000-0000-0000-000000000001',
              userName: 'Reader',
              description: '',
              avatarDataBase64: null,
              subscribersCount: 0,
              subscriptionsCount: 0,
              isSubscribed: false,
              activeBooks: [],
            },
          },
        },
      }),
    );
    await page.route('**/activeBookStatistic/getActiveBooksStatic**', (route) =>
      route.fulfill({
        json: {
          readingCalendar: [],
          readingProgressCalendar: [],
          books: [],
          averagePagesReadPerDay: 0,
          averagePagesReadPerWeek: 0,
          averagePagesReadPerMouth: 0,
          numberPagesReadPerYear: 0,
        },
      }),
    );
    if (path === '/profile' || path === '/activeBooks') {
      await page.route('**/api/diary?summary=true', (route) =>
        route.fulfill({
          json: {
            goals: { minutes: null, days: null, books: null, timeZone: 'UTC' },
            today: '2026-12-17',
            entries: [],
            streak: 0,
            record: 0,
            totalBooks: 0,
            totalReadings: 0,
            totalSeconds: 0,
            sessionCount: 0,
            pagesPerHour: null,
          },
        }),
      );
    }

    await page.goto(path);
    await expect(page.locator('main').getByText(heading).first()).toBeVisible({ timeout: 15000 });
    if (path === '/books' || path === '/activeBooks') {
      const name = path === '/books' ? 'Библиотека' : 'Мои книги';
      await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
    }

    if (path === '/activeBooks') {
      await expect(page.getByRole('heading', { name: 'Мои цели', level: 2 })).toBeVisible();
    }

    if (path === '/registration' || path === '/settings') {
      const nickname = page.getByLabel('Псевдоним');
      await expect(nickname).toHaveAccessibleDescription(
        'Уникальное имя, по которому вас смогут найти.',
      );
    }

    if (path === '/users') {
      await expect(page.getByText('Вы прочитали 45%')).toBeVisible();
      await page.getByRole('button', { name: 'Сравнить' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByText('Цветы для Элджернона')).toBeVisible();
      await dialog.getByRole('button', { name: 'Закрыть' }).press('Escape');
      await expect(dialog).toBeHidden();
      const search = page.getByLabel('Поиск читателей по имени, псевдониму или прочитанной книге');
      await search.fill('Дюна');
      await expect(page.getByText('42 подписчика')).toBeVisible();
      await page.getByRole('link', { name: /user_012345/ }).click();
      await expect(page).toHaveURL(/profile\?userId=/);
      await expect(search).toHaveCount(0);
      await page.goBack();
      await expect(search).toHaveValue('Дюна');
      await expect(page.getByText('42 подписчика')).toBeVisible();
      await search.clear();
      await expect(page.getByRole('tab', { name: 'Для вас' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(page.getByText('Вы прочитали 45%')).toBeVisible();
    }

    const viewport = page.viewportSize().width;
    for (const element of await page
      .locator('main button, main input, main a, main h1, main h2')
      .all()) {
      if (!(await element.isVisible())) continue;
      if (await element.evaluate((el) => Boolean(el.closest('#calendarStatistics-table'))))
        continue;
      const box = await element.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width, await element.evaluate((el) => el.outerHTML)).toBeLessThanOrEqual(
        viewport + 1,
      );
    }

    if (path === '/books' && viewport < 768) {
      const input = page.getByRole('searchbox', {
        name: 'Поиск книг по названию, автору, ISBN или метке',
      });
      const wrapper = input.locator('..');
      const inputBox = await input.boundingBox();
      const wrapperBox = await wrapper.boundingBox();
      const buttonBox = await page
        .getByRole('button', { name: 'Найти', exact: true })
        .boundingBox();
      expect(inputBox.y).toBeGreaterThanOrEqual(wrapperBox.y - 1);
      expect(inputBox.y + inputBox.height).toBeLessThanOrEqual(
        wrapperBox.y + wrapperBox.height + 1,
      );
      expect(Math.abs(wrapperBox.height - buttonBox.height)).toBeLessThanOrEqual(1);
    }

    if (path === '/users') {
      await expect(page.getByRole('button', { name: /Неинтересно/ })).toHaveCount(0);
      await page.route('**/user/subscribeUser?*', (route) => route.fulfill({ status: 204 }));
      await page.getByRole('button', { name: 'Подписаться' }).first().click();
      await expect(page.getByText('Популярные читатели')).toBeVisible();
      const profile = page.getByRole('link', { name: '@' + popularReader.userName });
      await expect(profile).toBeVisible();
      expect(await profile.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
        1,
      );
    }

    if (path === '/users' && viewport >= 992) {
      await page.setViewportSize({ width: 1920, height: 1080 });
      const main = await page.locator('main').boundingBox();
      const content = await page.locator('main > div').boundingBox();
      expect(content.width).toBe(1440);
      expect(content.x - main.x).toBeCloseTo((main.width - content.width) / 2, 0);
    }

    if (path === '/settings') {
      const card = page
        .getByRole('heading', { name: 'Настройки', exact: true })
        .locator('xpath=ancestor::div[contains(@class, "ant-card")][1]');
      const cardBox = await card.boundingBox();
      const mainBox = await page.locator('main').boundingBox();
      expect(Math.abs(cardBox.x + cardBox.width / 2 - mainBox.x - mainBox.width / 2)).toBeLessThan(
        1,
      );
      expect(cardBox.x).toBeGreaterThanOrEqual(mainBox.x);
      expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(mainBox.x + mainBox.width);
    }

    if (path === '/profile') {
      const tabs = page.getByRole('navigation', { name: 'Разделы профиля' });
      await expect(tabs.getByRole('link')).toHaveCount(4);
      expect(await tabs.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.getByText('Последний отзыв').click();
      await expect(page.getByRole('link', { name: 'Отзывы', exact: true })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await page.goBack();
      await expect(page.getByText('Последний отзыв')).toBeVisible();
      await expect(page.getByText('Последняя цитата')).toHaveCount(0);
      await tabs.getByText('Статистика').click();
      for (const section of ['dna', 'goals']) {
        await page.locator('#profile-' + section).scrollIntoViewIfNeeded();
        await expect(page.locator('#profile-' + section)).not.toHaveAttribute('tabindex', '0');
      }

      await expect(page.locator('#reader-dna')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Мои цели' })).toBeVisible();
      await tabs.getByText('Публикации').click();
      await page.getByRole('link', { name: 'Отзывы', exact: true }).click();
      const actions = await page.getByRole('button', { name: 'Действия с отзывом' }).boundingBox();
      const book = await page.getByRole('link', { name: 'Алая чума' }).boundingBox();
      expect(book.y - (actions.y + actions.height)).toBeGreaterThanOrEqual(12);
      for (const name of ['Отзывы на книги', 'Цитаты']) {
        if (name === 'Цитаты') await page.getByRole('link', { name, exact: true }).click();
        const heading = page.getByRole('heading', { name, exact: true });
        await expect.soft(heading.locator('..')).toHaveCSS('border-bottom-width', '1px');
      }
    }

    const padding = viewport <= 580 ? 16 : 24;
    for (const card of await page.locator('main .page-card').all()) {
      const top = await card.evaluate((el) => {
        const body = el.querySelector(':scope > .ant-card-body') ?? el;

        return (
          body.firstElementChild.getBoundingClientRect().top -
          el.getBoundingClientRect().top -
          el.clientTop
        );
      });
      expect.soft(top, (await card.innerText()).slice(0, 40)).toBeCloseTo(padding, 0);
    }

    if (path === '/profile') {
      const avatar = page.locator('main .ant-avatar').first();
      const name = page.getByRole('heading', { name: 'Reader', exact: true });
      const avatarBox = await avatar.boundingBox();
      const nameBox = await name.boundingBox();
      expect(avatarBox.x + avatarBox.width).toBeLessThanOrEqual(nameBox.x);
      await page.getByRole('link', { name: 'Книги', exact: true }).click();
      const shelves = page.getByRole('region', { name: 'Статус чтения' });
      await expect(shelves.getByText('Сейчас читает')).toBeVisible();
      await expect(shelves.getByText('Прочитано', { exact: true })).toBeVisible();
      await expect(shelves.getByText('Буду читать')).toBeVisible();
      await shelves.getByRole('button', { name: 'Все' }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('dialog').getByRole('button', { name: 'Закрыть' }).click();
      await page.evaluate(() => localStorage.setItem('language', 'ru'));
      await page.getByRole('link', { name: 'Статистика', exact: true }).click();
      await page.reload();
      await page.getByText('Подробная статистика', { exact: true }).click();
      const panel = page
        .locator('.ant-collapse-item')
        .filter({ hasText: 'Пока нет активных или прочитанных книг.' })
        .first();
      await expect(panel).toBeVisible();
      await expect(panel.locator('#statistics-book')).toHaveCount(0);
      const panelBox = await panel.boundingBox();
      for (const element of await panel
        .locator('section, .recharts-responsive-container, .ant-select')
        .all()) {
        const bounds = await element.boundingBox();
        expect(bounds.x).toBeGreaterThanOrEqual(panelBox.x);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(panelBox.x + panelBox.width);
      }
    }
  });
}
