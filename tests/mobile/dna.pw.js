import { test, expect } from '@playwright/test';

test('reader opens a recommendation and sees their shared traits on the book page', async ({
  page,
}) => {
  const user = { id: '00000000-0000-0000-0000-000000000001', userName: 'Reader', roles: [] };
  const empty = { items: [], totalCount: 0 };
  const book = { id: 'next', title: 'Вторая жизнь Уве', authors: 'Фредрик Бакман', match: 75 };
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => route.abort(),
  );
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: user } }),
  );
  await page.route('**/api/feed/posts/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          userById: { ...user, subscribersCount: 0, subscriptionsCount: 0, favoriteCategories: [] },
          notifications: empty,
          quotes: empty,
          reading: empty,
          finished: empty,
          wanted: empty,
          bookOpinions: empty,
          bookById: [
            {
              ...book,
              bookAuthors: [],
              bookCategories: [],
              bookOpinionsCount: 0,
              description: 'Роман',
              isActiveBook: false,
              averageRating: 4,
              hasOpinion: false,
            },
          ],
        },
      },
    }),
  );
  await page.route('**/api/dna', (route) =>
    route.fulfill({
      json: {
        completed: 5,
        favorites: 4,
        traits: [
          { key: 'characters', count: 4, total: 4, examples: [] },
          {
            key: 'humor',
            count: 2,
            total: 3,
            examples: [{ ...book, id: 'read', title: 'Рассказ', grade: 5 }],
          },
        ],
        recommendation: book,
      },
    }),
  );
  await page.route('**/api/dna/books/next', (route) =>
    route.fulfill({
      json: {
        viewerId: user.id,
        completed: false,
        feedback: null,
        match: 75,
        sharedTraits: ['characters'],
        traits: [
          { key: 'characters', score: 4, reason: 'За суровым характером скрывается доброта.' },
        ],
      },
    }),
  );
  await page.goto('/profile');
  const profile = page.locator('#reader-dna');
  await profile.getByRole('button', { name: /Юмор/ }).click();
  await expect(profile.getByText('Рассказ')).toBeVisible();
  expect(await profile.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('link', { name: /Вам может понравиться/ }).click();
  await expect(page.getByText('75%', { exact: true })).toBeVisible();
  await expect(page.getByText(/любимых книгах есть сложные герои/)).toBeVisible();
  await expect(page.getByText('За суровым характером скрывается доброта.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
