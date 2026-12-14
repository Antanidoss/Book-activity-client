import { test, expect } from '@playwright/test';

test('creates a new category from the book form when saving', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'admin', userName: 'Admin', roles: ['Admin'] } },
    }),
  );
  await page.route('**/graphql', (route) => {
    const query = route.request().postDataJSON().query;

    return route.fulfill({
      json: {
        data: query.includes('categories')
          ? { categories: { items: [] } }
          : { authors: { items: [{ id: 'author-id', firstName: 'Jane', surname: 'Austen' }] } },
      },
    });
  });
  let created;
  let attempts = 0;
  await page.route('**/category/add', (route) => {
    created = route.request().postDataJSON();
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 500, json: {} });

    return route.fulfill({ json: { id: 'category-id', title: 'Fantasy' } });
  });
  let book;
  await page.route('**/book/add', (route) => {
    book = route.request().postDataBuffer().toString('latin1');

    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto('/admin/');
  await page.getByLabel('Название', { exact: true }).fill('A book');
  await page.getByLabel('Описание', { exact: true }).fill('Description');
  await page.locator('#add-book_authors').click();
  await page.locator('#add-book_authors').fill('Jane');
  await page.getByTitle('Jane Austen').last().click();
  await page.locator('#add-book_categories').click();
  await page.locator('#add-book_categories').fill('Fantasy');
  await page.getByText('Создать категорию: Fantasy', { exact: true }).click({ timeout: 4000 });
  expect(created).toBeUndefined();
  await page.locator('input[type=file]').setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
  });
  await page.getByRole('button', { name: 'Добавить книгу', exact: true }).click();
  await expect.poll(() => created).toEqual({ title: 'Fantasy' });
  await expect(page.getByText('Не удалось сохранить книгу. Попробуйте ещё раз')).toBeVisible();
  expect(book).toBeUndefined();
  await page.locator('#add-book button[type=submit]').click();
  await expect.poll(() => book).toContain('category-id');
  expect(attempts).toBe(2);
});

test('uses an existing category and does not offer a duplicate', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'admin', userName: 'Admin', roles: ['Admin'] } },
    }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: { data: { categories: { items: [{ id: 'existing', title: 'Fantasy' }] } } },
    }),
  );
  await page.goto('/admin/');
  const signOut = await page.getByRole('button', { name: 'Выйти' }).boundingBox();
  const header = await page
    .getByRole('heading', { name: 'Администрирование', exact: true })
    .boundingBox();
  expect(header.y - (signOut.y + signOut.height)).toBeGreaterThanOrEqual(24);
  await page.locator('#add-book_categories').click();
  await page.locator('#add-book_categories').fill('fantasy');
  await expect(page.getByTitle('Fantasy').last()).toBeVisible();
  await expect(page.getByText('Создать категорию: fantasy', { exact: true })).toHaveCount(0);
  await page.getByTitle('Fantasy').last().click();
  await expect(page.locator('.ant-select-selection-item').getByText('Fantasy')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Добавить категорию', exact: true })).toHaveCount(
    0,
  );
});
