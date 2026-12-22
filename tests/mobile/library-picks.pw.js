import { expect, test } from '@playwright/test';

const items = Array.from({ length: 8 }, (_, i) => ({
  id: String(i),
  title: 'Мастер и Маргарита · ' + (i + 1),
  imageDataBase64: null,
  openLibraryCoverId: null,
  averageRating: 4.8,
  bookOpinionsCount: 112,
  bookAuthors: [{ author: { firstName: 'Михаил', surname: 'Булгаков' } }],
  isActiveBook: false,
}));

test('browse compact picks, expand a row and find a book outside the recommendations', async ({
  page,
  isMobile,
}) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  const searches = [];
  await page.route('**/graphql', (route) => {
    const { query, variables } = route.request().postDataJSON();
    if (query.includes('books(')) searches.push(variables);
    const results = variables.search ? [{ ...items[0], title: 'Солярис' }] : items;

    return route.fulfill({
      json: {
        data: {
          libraryPicks: [
            { kind: 'PERSONAL', items },
            { kind: 'RECENT', items: [{ ...items[0], id: 'new', title: 'Дюна' }] },
          ],
          books: { items: results, totalCount: results.length },
          notifications: { items: [], totalCount: 0 },
        },
      },
    });
  });
  await page.goto('/books');
  const section = page.getByRole('region', { name: 'Для вас' });
  const cards = section.getByRole('article');
  await expect(cards).toHaveCount(8);
  expect(searches).toEqual([]);
  for (const width of isMobile ? [320, 390, 430] : [1024, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(cards.nth(2)).toBeInViewport({ ratio: 1 });
    expect((await cards.first().boundingBox()).y).toBe((await cards.nth(2).boundingBox()).y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }

  await section.getByRole('button', { name: 'Все · Для вас' }).click();
  await expect(section.getByRole('button', { name: 'Свернуть · Для вас' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  if (isMobile)
    expect((await cards.nth(3).boundingBox()).y).toBeGreaterThan(
      (await cards.first().boundingBox()).y,
    );
  await cards
    .first()
    .getByRole('button', { name: /Добавить в мои книги/ })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  const search = page.getByRole('searchbox');
  await search.fill('Солярис');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: 'Солярис' })).toBeVisible();
  await expect(section).toHaveCount(0);
  expect(searches.at(-1)).toMatchObject({ search: 'Солярис', skip: 0, take: 40 });
  await page.getByText('Подборки', { exact: true }).click();
  await expect(search).toHaveValue('');
  await expect(section).toBeVisible();
  await page.getByText('Все книги', { exact: true }).click();
  const catalog = page.getByRole('article');
  await expect(catalog).toHaveCount(8);
  await expect(catalog.nth(2)).toBeInViewport({ ratio: 1 });
  expect((await catalog.first().boundingBox()).y).toBe((await catalog.nth(2).boundingBox()).y);
  expect(searches.at(-1).search).toBeUndefined();
});

test('guest retries a failed request and sees only available sections', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  let attempts = 0;
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json:
        attempts++ === 0
          ? { errors: [{ message: 'internal diagnostic' }] }
          : { data: { libraryPicks: [{ kind: 'DAILY', items }] } },
    }),
  );
  await page.goto('/books');
  await expect(page.getByText('Не удалось загрузить подборки.')).toBeVisible();
  await expect(page.getByText('internal diagnostic')).toHaveCount(0);
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.getByRole('heading', { name: 'Подборка дня' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Для вас' })).toHaveCount(0);
});
