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
          activeBooks: {
            totalCount: 1,
            items: [{ id: 'active', paperPageCount: 100, readingFraction: 1, book }],
          },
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

async function expectSegments(scale, active) {
  const segments = scale.locator(':scope > span');
  await expect(segments).toHaveCount(5);
  const colors = await segments.evaluateAll((items) =>
    items.map((item) => getComputedStyle(item).backgroundColor),
  );
  const filled = colors[active[0] - 1];
  expect(new Set(colors).size).toBe(2);
  expect(colors.flatMap((color, i) => (color === filled ? [i + 1] : []))).toEqual(active);
}

test('reader opens a favorite example and sees shared traits on the book page', async ({
  page,
}) => {
  const book = {
    id: 'next',
    title: 'Вторая жизнь Уве',
    description: 'Роман',
    authors: 'Фредрик Бакман',
  };
  const user = await mockCatalog(page, book);
  await page.route('**/api/dna', (route) =>
    route.fulfill({
      json: {
        completed: 5,
        favorites: 4,
        traits: [],
        sections: [
          {
            group: 'business',
            traits: [{ key: 'psychology', count: 2, total: 2, examples: [] }],
          },
          {
            group: 'fiction',
            traits: [
              { key: 'characters', count: 4, total: 4, examples: [] },
              {
                key: 'humor',
                count: 2,
                total: 3,
                examples: [{ ...book, grade: 5 }],
              },
            ],
            recommendation: { id: 'other', title: 'Другая книга', match: 75 },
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
  await expect(profile.getByText('Вторая жизнь Уве')).toBeVisible();
  await expect(profile.getByText('Другая книга')).toHaveCount(0);
  expect(await profile.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await profile.getByRole('link', { name: /Вторая жизнь Уве/ }).click();
  await expect(page.getByText('По чертам — 75%')).toBeVisible();
  await expectSegments(page.getByRole('img', { name: 'Сложные герои, 4 из 5' }), [1, 2, 3, 4]);
  await expect(page.getByText(/любимых книгах есть сложные герои/)).toBeVisible();
  await expect(page.getByText('За суровым характером скрывается доброта.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('style similarity stays on the book page even when the profile has no traits', async ({
  page,
}) => {
  const book = { id: 'guide', title: 'Переговоры', authors: 'Автор', description: 'О диалогах' };
  await mockCatalog(page, book);
  await page.route('**/api/dna', (route) =>
    route.fulfill({
      json: {
        completed: 2,
        favorites: 2,
        traits: [],
        sections: [],
        styleRecommendation: { ...book, match: 76 },
      },
    }),
  );
  await page.route('**/api/dna/books/guide?adaptive=true', (route) =>
    route.fulfill({
      json: {
        groups: ['business'],
        match: 67,
        styleMatch: 76,
        traits: [],
        formats: ['applied', 'dialogues', 'work', 'checklists'],
        axes: [
          { key: 'application', score: 1, source: 'ai' },
          { key: 'guidance', score: 3, source: 'readers' },
          { key: 'illustration', score: 5, source: 'readers' },
        ],
      },
    }),
  );
  await page.goto('/profile');
  const profile = page.locator('#reader-dna');
  await expect(profile.getByText('Первые наблюдения')).toBeVisible();
  await expect(profile.getByRole('link')).toHaveCount(0);
  await page.goto('/book?bookId=guide');
  await expect(page.getByText('По подаче — 76%')).toBeVisible();
  await expect(page.getByText('Примеры диалогов')).toBeVisible();
  for (const label of ['Теория', 'Практика', 'Концепции', 'Инструкции', 'Рассуждения', 'Примеры']) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }

  for (const score of [1, 3, 5]) {
    const track = page.getByRole('img', { name: new RegExp(score + ' из 5') });
    await expectSegments(track, [score]);
  }

  await page.emulateMedia({ forcedColors: 'active' });
  await expectSegments(page.getByRole('img', { name: /Теория.*Практика/ }), [1]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a reader can rate a single scale with the keyboard', async ({ page }) => {
  const user = await mockCatalog(page, { id: 'guide', title: 'Переговоры' });
  await page.route('**/api/dna/books/guide?adaptive=true', (route) =>
    route.fulfill({
      json: { groups: ['business'], completed: true, viewerId: user.id, traits: [], axes: [] },
    }),
  );
  await page.route('**/api/dna/books/guide/feedback', (route) => route.fulfill({ status: 204 }));
  await page.goto('/activeBooks');
  await page.getByRole('button', { name: 'Мои впечатления' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Как подан материал?' }).click();
  const group = dialog.getByRole('radiogroup', { name: 'Стратегия — Тактика' });
  await group.getByRole('radio', { name: '3' }).press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(group.getByRole('radio', { name: '4' })).toBeChecked();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const saving = page.waitForRequest('**/api/dna/books/guide/feedback');
  await dialog.getByRole('button', { name: 'Сохранить ответы' }).click();
  expect((await saving).postDataJSON()).toEqual({
    liked: [],
    pace: null,
    mood: null,
    ratings: { focus: 4 },
  });
  await expect(dialog.getByText('Изменить ответы')).toBeVisible();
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
