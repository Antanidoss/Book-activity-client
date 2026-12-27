import { test, expect } from '@playwright/test';

test('a new post keeps its text and book mentions across navigation and preview', async ({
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
  await page.route('**/api/feed/list?avatarUrls=true', (route) =>
    route.fulfill({ json: { items: [], before: null } }),
  );
  await page.route('**/graphql', (route) => {
    const search = route.request().postDataJSON().variables?.filter?.title?.contains;
    const items = search ? books.filter((book) => book.title.includes(search)) : books;

    return route.fulfill({
      json: {
        data: {
          notifications: { items: [], totalCount: 0 },
          activeBooks: { items: [], totalCount: 0 },
          books: { items, totalCount: items.length },
        },
      },
    });
  });
  let respond;
  const pending = new Promise((resolve) => (respond = resolve));
  await page.route('**/api/feed/posts', (route) => respond(route));
  await page.goto('/activeBooks');
  await page
    .locator('a[href="/feed"], [role=menuitem]')
    .filter({ hasText: 'Лента' })
    .first()
    .click();
  await page.getByRole('button', { name: 'Создать пост' }).click();
  const dialog = page.getByRole('dialog');
  const picker = dialog.getByRole('combobox', { name: 'Упомянуть книги' });
  for (const book of books) {
    await picker.click();
    await picker.fill(book.title);
    await page.locator('.ant-select-item-option').filter({ hasText: book.title }).click();
  }

  await dialog.getByLabel('Заголовок поста').fill('Черновик');
  await dialog.getByLabel('Текст поста').fill('Не потерять текст');
  await page.goBack();
  await expect(page).toHaveURL(/activeBooks/);
  await expect(dialog).toHaveCount(0);
  await page.goForward();
  await page.getByRole('button', { name: 'Создать пост' }).click();
  await expect(dialog.getByLabel('Заголовок поста')).toHaveValue('Черновик');
  await expect(dialog.getByLabel('Текст поста')).toHaveText('Не потерять текст');
  await dialog.getByText('Предпросмотр', { exact: true }).click();
  for (const book of books)
    await expect(dialog.getByText(book.title, { exact: true })).toBeVisible();
  await dialog.getByText('Редактор', { exact: true }).click();
  await expect(dialog.locator('.ant-select-selection-item-content')).toHaveText(
    books.map((book) => book.title),
  );
  await dialog.getByRole('button', { name: 'Опубликовать' }).click();
  const submission = await pending;
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Мои книги', exact: true })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('button', { name: 'Создать пост' })).toBeDisabled();
  await submission.fulfill({ status: 204 });
  await page.getByRole('button', { name: 'Создать пост' }).click();
  await expect(dialog.getByLabel('Заголовок поста')).toHaveValue('');
  await expect(dialog.getByLabel('Текст поста')).toBeEmpty();
  await expect(dialog.locator('.ant-select-selection-item-content')).toHaveCount(0);
});
