import { test, expect } from '@playwright/test';

const books = [
  { id: 'b1', title: 'North Light' },
  { id: 'b2', title: 'River Road' },
];

test.beforeEach(async ({ page }) => {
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
  await page.goto('/activeBooks');
  await page
    .locator('a[href="/feed"], [role=menuitem]')
    .filter({ hasText: 'Лента' })
    .first()
    .click();
  await page.getByRole('button', { name: 'Создать пост' }).click();
});

test('Enter adds a matching book and never removes an earlier mention', async ({ page }) => {
  const picker = page.getByRole('combobox', { name: 'Упомянуть книги' });
  const selected = page.locator('.ant-select-selection-item-content');
  await picker.click();
  await page.locator('.ant-select-item-option').filter({ hasText: books[0].title }).click();
  await picker.fill('Missing');
  await expect(page.getByText('Книги не найдены')).toBeVisible();
  await picker.press('Enter');
  await expect(selected).toHaveText([books[0].title]);
  await picker.fill(books[1].title);
  await expect(page.locator('.ant-select-item-option:visible')).toHaveText([books[1].title]);
  await picker.press('Enter');
  await expect(selected).toHaveText(books.map((book) => book.title));
});

test('selected mentions do not displace other matches from the first ten results', async ({
  page,
}) => {
  const matches = Array.from({ length: 11 }, (_, i) => ({ id: 'm' + i, title: 'Book ' + i }));
  await page.route('**/graphql', (route) => {
    const { take } = route.request().postDataJSON().variables;
    if (!take) return route.fallback();

    return route.fulfill({
      json: { data: { books: { items: matches.slice(0, take), totalCount: matches.length } } },
    });
  });
  const picker = page.getByRole('combobox', { name: 'Упомянуть книги' });
  await picker.click();
  await page.getByText('Book 0', { exact: true }).click();
  await picker.click();
  await picker.fill('Book');
  await expect(page.getByText('Book 10', { exact: true })).toBeVisible();
});

test('book mentions distinguish pending, empty and failed searches', async ({ page }) => {
  let release;
  const pending = new Promise((resolve) => (release = resolve));
  await page.route('**/graphql', async (route) => {
    const term = route.request().postDataJSON().variables?.filter?.title?.contains;
    if (term === 'North') await pending;
    if (term === 'Fail') return route.fulfill({ json: { errors: [{ message: 'unavailable' }] } });

    return route.fallback();
  });
  const picker = page.getByRole('combobox', { name: 'Упомянуть книги' });
  await picker.click();
  const requested = page.waitForRequest(
    (request) =>
      request.url().endsWith('/graphql') &&
      request.postDataJSON()?.variables?.filter?.title?.contains === 'North',
  );
  await picker.fill('North');
  await requested;
  const dropdown = page.locator('.ant-select-dropdown:visible');
  await expect(dropdown.locator('.ant-spin')).toBeVisible();
  await expect(dropdown).not.toContainText('Нет данных');
  release();
  await expect(dropdown.locator('.ant-select-item-option')).toHaveText(['North Light']);
  await picker.press('Escape');
  await expect(picker).toHaveAttribute('aria-expanded', 'false');
  await picker.press('ArrowDown');
  await expect(picker).toHaveValue('North');
  await expect(dropdown.locator('.ant-select-item-option')).toHaveText(['North Light']);
  await picker.fill('Missing');
  await expect(dropdown).toContainText('Книги не найдены');
  await picker.fill('Fail');
  await expect(dropdown).toContainText('Не удалось загрузить варианты');
});

test('a new post keeps its text and book mentions across navigation and preview', async ({
  page,
}) => {
  let respond;
  const pending = new Promise((resolve) => (respond = resolve));
  await page.route('**/api/feed/posts', (route) => respond(route));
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
