import { test, expect } from '@playwright/test';

async function mockCatalog(page, book) {
  const user = { id: '00000000-0000-0000-0000-000000000001', userName: 'Reader', roles: [] };
  const empty = { items: [], totalCount: 0 };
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
          books: empty,
          bookTags: [],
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
              isActiveBook: false,
              averageRating: 4,
              hasOpinion: false,
            },
          ],
        },
      },
    }),
  );

  return user;
}

test('reader interests open a filtered catalogue without any DNA traits', async ({ page }) => {
  await mockCatalog(page, { id: 'book', title: 'Книга' });
  await page.route('**/api/dna', (route) =>
    route.fulfill({
      json: { completed: 1, favorites: 1, traits: [], sections: [], interests: ['История науки'] },
    }),
  );
  await page.goto('/profile');
  const panel = page.locator('#reader-dna');
  await expect(panel.getByRole('heading', { name: 'Ваши интересы' })).toBeVisible();
  await panel.getByRole('link', { name: 'История науки' }).click();
  await expect(page.getByRole('button', { name: /История науки/ })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('tag')).toBe('История науки');
  await page.getByRole('button', { name: 'Нет моей книги' }).click();
  await expect(page.getByRole('dialog', { name: 'Заявка на добавление книги' })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('tag')).toBe('История науки');
  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /История науки/ })).toBeVisible();
});

test('reader opens a recommendation and sees their shared traits on the book page', async ({
  page,
}) => {
  const book = {
    id: 'next',
    title: 'Вторая жизнь Уве',
    description: 'Роман',
    authors: 'Фредрик Бакман',
    match: 75,
  };
  const user = await mockCatalog(page, book);
  await page.route('**/api/dna', (route) =>
    route.fulfill({
      json: {
        completed: 5,
        favorites: 4,
        traits: [],
        recommendation: null,
        sections: [
          {
            group: 'business',
            traits: [{ key: 'psychology', count: 2, total: 2, examples: [] }],
            recommendation: null,
          },
          {
            group: 'fiction',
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
        ],
      },
    }),
  );
  await page.route('**/api/dna/books/next?adaptive=true', (route) =>
    route.fulfill({
      json: {
        viewerId: user.id,
        completed: false,
        feedback: null,
        match: 75,
        groups: ['fiction'],
        sharedTraits: ['characters'],
        traits: [
          { key: 'characters', score: 4, reason: 'За суровым характером скрывается доброта.' },
          { key: 'humor', score: 4, reason: 'Ирония.' },
          { key: 'emotion', score: 4, reason: 'Трогательные сцены.' },
        ],
      },
    }),
  );
  await page.goto('/profile');
  const profile = page.locator('#reader-dna');
  await expect(
    profile
      .getByRole('region', { name: 'Бизнес и саморазвитие' })
      .getByRole('button', { name: /Психология общения/ }),
  ).toBeVisible();
  await profile.getByRole('button', { name: /Юмор/ }).click();
  await expect(profile.getByText('Рассказ')).toBeVisible();
  expect(await profile.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('link', { name: /Вам может понравиться/ }).click();
  await expect(page.getByText('75%', { exact: true })).toBeVisible();
  await expect(page.getByText(/любимых книгах есть сложные герои/)).toBeVisible();
  await expect(page.getByText('За суровым характером скрывается доброта.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('marketing shows communication and methods without a fictional plot', async ({ page }) => {
  await mockCatalog(page, {
    id: 'marketing',
    title: 'Интервью с клиентами',
    authors: 'Автор',
    description: 'Как задавать вопросы покупателям и проверять бизнес-идеи.',
  });
  await page.route('**/api/dna/books/marketing?adaptive=true', (route) =>
    route.fulfill({
      json: {
        groups: ['business'],
        match: null,
        traits: [
          { key: 'practice', score: 5, reason: 'Как проверить бизнес-идею.' },
          { key: 'psychology', score: 4, reason: 'Как разговаривать с покупателями.' },
          { key: 'methods', score: 4, reason: 'Как задавать вопросы на интервью.' },
        ],
      },
    }),
  );
  await page.goto('/book?bookId=marketing');
  await expect(page.getByText('Психология общения', { exact: true })).toBeVisible();
  await expect(page.getByText('Особенности книги')).toBeVisible();
  await expect(page.getByText(/Сложные герои|Напряжённый сюжет|без спойлеров/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
