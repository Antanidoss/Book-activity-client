import { expect, test } from '@playwright/test';

test('readers can select a genre from the catalogue filter', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          books: { items: [], totalCount: 0 },
          categories: { items: [{ id: 'fantasy', title: 'Фантастика' }] },
        },
      },
    }),
  );
  await page.goto('/books');
  await page.getByRole('button', { name: 'Фильтры книг' }).click();
  const input = page.getByRole('combobox', { name: 'Категории' });
  await input.click();
  await input.fill('Фант');
  await page.locator('.ant-select-item-option').getByText('Фантастика').click({ timeout: 4000 });
  await page.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByRole('button', { name: 'Фантастика ×' })).toBeVisible();
});

test('a failed genre search tells the reader to retry in the catalogue filter', async ({
  page,
}) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) => {
    const variables = route.request().postDataJSON().variables;
    if (variables?.title === 'Фант')
      return route.fulfill({ json: { errors: [{ message: 'Category search unavailable' }] } });

    return route.fulfill({ json: { data: { books: { items: [], totalCount: 0 } } } });
  });
  await page.goto('/books');
  await page.getByRole('button', { name: 'Фильтры книг' }).click();
  const result = page.waitForResponse(
    (response) =>
      response.url().endsWith('/graphql') &&
      response.request().postDataJSON()?.variables?.title === 'Фант',
  );
  const input = page.getByRole('combobox', { name: 'Категории' });
  await input.click();
  await input.fill('Фант');
  expect((await (await result).json()).errors).toHaveLength(1);
  await expect(
    page.getByText('Не удалось загрузить варианты. Повторите поиск.', { exact: true }),
  ).toBeVisible();
});
