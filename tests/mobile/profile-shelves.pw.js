import { test, expect } from '@playwright/test';
import { mockReaderDna } from './dna.js';

test('profile shows six ordered shelves, expands and pages through a personal shelf', async ({
  page,
}) => {
  const id = '00000000-0000-0000-0000-000000000001';
  const user = { id, userName: 'Reader', roles: [] };
  const empty = { totalCount: 0, items: [] };
  const books = Array.from({ length: 11 }, (_, i) => ({
    id: String(i),
    title: 'Книга ' + (i + 1),
    coverUrl: null,
    openLibraryCoverId: null,
  }));
  const shelves = ['Советую прочитать', 'Личное', 'Фантастика', 'Я'.repeat(100)].map((name, i) => ({
    id: 's' + i,
    name,
    isPublic: i !== 1,
    count: i ? 0 : books.length,
    books: i ? [] : books.slice(0, 3),
  }));
  const order = ['s0', 'Finished', 's1', 'Reading', 's2', 'Want to read', 's3'];
  await mockReaderDna(page);
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: user } }),
  );
  await page.route('**/api/feed/posts/**', (route) => route.fulfill({ json: [] }));
  let reading = { totalCount: 1, items: [{ book: books[0] }] };
  await page.route('**/graphql', (route) => {
    const { variables } = route.request().postDataJSON();
    const skip = variables?.skip ?? 0;

    return route.fulfill({
      json: {
        data: {
          userById: {
            ...user,
            description: '',
            avatarDataBase64: null,
            subscribersCount: 0,
            subscriptionsCount: 0,
            isSubscribed: false,
            favoriteCategories: [],
          },
          notifications: empty,
          quotes: empty,
          reading,
          profileReviews: empty,
          finished: empty,
          wanted: empty,
          profileShelves: { order, shelves },
          profileShelfBooks:
            variables?.shelfId === 's0' && variables?.userId === id
              ? { totalCount: books.length, items: books.slice(skip, skip + 10) }
              : empty,
        },
      },
    });
  });
  await page.goto('/profile');
  await expect(page.getByRole('link', { name: 'Книга 1', exact: true })).toBeInViewport();
  await expect(page.getByText('Советую прочитать')).toHaveCount(0);
  await expect(page.getByText('Активность чтения')).toHaveCount(0);
  reading = { totalCount: 4, items: books.slice(1, 4).map((book) => ({ book })) };
  await page.evaluate(() => window.dispatchEvent(new Event('shelves-updated')));
  await expect(page.getByText('Все книги в процессе чтения (4)')).toBeVisible();
  await page.getByRole('link', { name: 'Книги', exact: true }).press('Enter');
  const region = page.getByRole('region', { name: 'Статус чтения' });
  const all = region.getByRole('button', { name: /^Все · / });
  await expect(all).toHaveCount(6);
  await expect(all.first()).toHaveAccessibleName('Все · Советую прочитать');
  await expect(region.getByLabel('Приватная полка')).toHaveCount(1);
  // Cards above the shelves can still change height while profile data loads.
  await region.getByRole('button', { name: 'Показать все полки' }).press('Enter');
  const collapse = region.getByRole('button', { name: 'Свернуть полки' });
  await expect(collapse).toHaveAttribute('aria-expanded', 'true');
  await expect(all).toHaveCount(7);
  await expect(region.getByText(shelves[3].name)).toBeVisible();
  expect(await region.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await collapse.press('Enter');
  await expect(all).toHaveCount(6);
  await all.first().click();
  const dialog = page.getByRole('dialog', { name: shelves[0].name });
  await expect(dialog.getByText('Книга 1', { exact: true }).first()).toBeVisible();
  await dialog.getByTitle('2', { exact: true }).click();
  await expect(dialog.getByText('Книга 11', { exact: true }).first()).toBeVisible();
});
