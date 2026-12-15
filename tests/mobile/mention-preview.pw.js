import { test, expect } from '@playwright/test';

test('selected book titles survive switching to preview after a different book search', async ({
  page,
}) => {
  const books = [
    { id: 'b1', title: 'North Light' },
    { id: 'b2', title: 'River Road' },
  ];
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/api/feed/list', (route) =>
    route.fulfill({ json: { items: [], before: null } }),
  );
  await page.route('**/graphql', (route) => {
    const search = route.request().postDataJSON().variables?.filter?.title?.contains;
    const items = search ? books.filter((book) => book.title.includes(search)) : books;

    return route.fulfill({
      json: {
        data: {
          notifications: { items: [], totalCount: 0 },
          books: { items, totalCount: items.length },
        },
      },
    });
  });
  await page.goto('/feed');
  await page.getByRole('button', { name: 'Создать пост' }).click();
  const dialog = page.getByRole('dialog');
  const picker = dialog.getByRole('combobox', { name: 'Упомянуть книги' });
  for (const book of books) {
    await picker.click();
    await picker.fill(book.title);
    await page.locator('.ant-select-item-option').filter({ hasText: book.title }).click();
  }

  await dialog.getByText('Предпросмотр', { exact: true }).click();
  for (const book of books)
    await expect(dialog.getByText(book.title, { exact: true })).toBeVisible();
  await dialog.getByText('Редактор', { exact: true }).click();
  await expect(dialog.locator('.ant-select-selection-item-content')).toHaveText(
    books.map((book) => book.title),
  );
});
