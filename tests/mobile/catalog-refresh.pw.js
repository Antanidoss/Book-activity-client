import { expect, test } from '@playwright/test';

test('catalog search updates the rating of a book already on screen', async ({ page }) => {
  const book = {
    id: 'b1',
    title: 'North Light',
    imageDataBase64: null,
    openLibraryCoverId: null,
    isActiveBook: false,
    averageRating: 3,
    bookOpinionsCount: 1,
    bookAuthors: [],
  };
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) => {
    const variables = route.request().postDataJSON().variables;
    const search = variables?.search;
    const items =
      search === book.title
        ? [{ ...book, averageRating: 4, bookOpinionsCount: 2 }]
        : [book, { ...book, id: 'b2', title: 'River Road' }];

    return route.fulfill({
      json: {
        data: {
          libraryPicks: [{ kind: 'RECENT', items }],
          books: { items, totalCount: items.length },
        },
      },
    });
  });
  await page.goto('/books');
  const card = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: book.title }) });
  await expect(card.getByLabel('3.0 из 5')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'River Road' })).toBeVisible();
  const search = page.getByRole('searchbox', {
    name: 'Поиск книг по названию, автору, ISBN или метке',
  });
  await search.fill(book.title);
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: 'River Road' })).toHaveCount(0);
  await expect(card.getByLabel('4.0 из 5')).toBeVisible();
});
