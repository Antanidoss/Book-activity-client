import { test, expect } from '@playwright/test';
import { selectAdminSection } from './admin-navigation';

test('administrator opens recurring jobs on the configured API from the section menu', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('language', 'ru'));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'admin', userName: 'Admin', roles: ['Admin'] } },
    }),
  );
  await page.route('**/graphql', (route) => route.fulfill({ json: { data: {} } }));
  const sessionRequest = page.waitForRequest('**/user/getCurrentUser');
  await page.goto('/admin/');
  const dashboard = (await sessionRequest)
    .url()
    .replace(/\/user\/getCurrentUser$/, '/hangfire/recurring');
  await page.route(dashboard, (route) =>
    route.fulfill({ contentType: 'text/html', body: 'Hangfire' }),
  );

  await selectAdminSection(page, 'Администрирование фоновых задач');
  const link = page.getByRole('link', { name: 'Открыть панель Hangfire' });
  await expect(link).toHaveJSProperty('href', dashboard);
  await link.click();
  await expect(page).toHaveURL(dashboard);
});

test('administrator adds a category and selects it for a new book', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'admin', userName: 'Admin', roles: ['Admin'] } },
    }),
  );
  let authors = [{ id: 'existing', firstName: 'Jane', surname: 'Smith' }];
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          notifications: { items: [], totalCount: 0 },
          authors: { items: authors },
          categories: { items: [] },
        },
      },
    }),
  );
  let sent;
  await page.route('**/category/add', (route) => {
    sent = route.request().postDataJSON();

    return route.fulfill({ json: { id: 'category-id', title: 'Fantasy' } });
  });
  await page.goto('/admin/');
  await page.locator('#add-book_categories').click();
  await page.locator('#add-book_categories').fill('Fantasy');
  await page.getByText('Создать категорию: Fantasy', { exact: true }).click();
  expect(sent).toBeUndefined();
  await page.getByLabel('Название', { exact: true }).fill('A new book');
  await page.getByLabel('Описание', { exact: true }).fill('A description');
  await selectAdminSection(page, 'Редактировать книгу');
  await selectAdminSection(page, 'Добавить книгу');
  await expect(page.getByLabel('Название', { exact: true })).toHaveValue('A new book');
  await page.locator('#add-book_authors').click();
  const author = page.locator('#add-book_authors');
  await author.fill('Jane');
  await expect(page.getByText('Jane Smith', { exact: true })).toBeVisible();
  authors = [];
  await author.fill('unknown');
  await expect(page.getByText('Jane Smith', { exact: true })).toBeHidden();
  authors = [{ id: 'author-id', firstName: 'Jane', surname: 'Austen' }];
  await author.fill('Jane');
  await page.locator('.ant-select-item-option').getByText('Jane Austen').click({ timeout: 4000 });
  await page.locator('input[type=file]').setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
  });
  let body;
  await page.route('**/book/add', (route) => {
    body = route.request().postDataBuffer().toString('latin1');

    return route.fulfill({ status: 200, json: {} });
  });
  await page.getByRole('button', { name: 'Добавить книгу', exact: true }).click();
  await expect.poll(() => sent).toEqual({ title: 'Fantasy' });
  await expect.poll(() => body).toContain('A new book');
  expect(body).toContain('author-id');
  expect(body).toContain('category-id');
  expect(body).toContain('cover.png');
  await expect(page.getByText('Книга добавлена', { exact: true })).toBeVisible();
});

test('administrator finds and edits a book in the separate app', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'admin', userName: 'Admin', roles: ['Admin'] } },
    }),
  );
  await page.route('**/graphql', (route) => {
    const query = route.request().postDataJSON().query;
    const data = query.includes('bookById')
      ? {
          bookById: [
            {
              id: 'book-id',
              title: 'Old title',
              description: 'Description',
              isbn: '',
              bookAuthors: [{ author: { id: 'author-id', firstName: 'Jane', surname: 'Austen' } }],
              bookCategories: [],
            },
          ],
        }
      : { books: { totalCount: 1, items: [{ id: 'book-id', title: 'Old title' }] } };

    return route.fulfill({ json: { data } });
  });
  let update;
  await page.route('**/book/update', (route) => {
    update = route.request().postDataJSON();

    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto('/admin/');
  await selectAdminSection(page, 'Редактировать книгу');
  await page.getByLabel('Название книги').fill('Old title');
  await page.getByRole('button', { name: 'Поиск' }).click();
  await page.getByRole('combobox', { name: 'Выберите книгу' }).click();
  await page.getByTitle('Old title').last().click();
  const editPanel = page.getByRole('region', { name: 'Редактировать книгу' });
  await editPanel.getByLabel('Название', { exact: true }).fill('Updated title');
  await editPanel.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect.poll(() => update?.title).toBe('Updated title');
  expect(update.bookId).toBe('book-id');
});

test('administrator sign-in card and both headings are centered in the viewport', async ({
  page,
}) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: false, result: null } }),
  );
  await page.goto('/admin/');
  const card = page
    .locator('.ant-card')
    .filter({ has: page.getByRole('heading', { name: 'Вход для администратора' }) });
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  const width = page.viewportSize().width;
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(1);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);

  for (const level of [1, 2]) {
    const lineCenters = await page.getByRole('heading', { level }).evaluate((heading) => {
      const range = document.createRange();
      range.selectNodeContents(heading);

      return Array.from(range.getClientRects(), (line) => line.x + line.width / 2);
    });
    expect(lineCenters.length).toBeGreaterThan(0);
    for (const center of lineCenters) {
      expect(Math.abs(center - width / 2)).toBeLessThan(1);
    }
  }
});
