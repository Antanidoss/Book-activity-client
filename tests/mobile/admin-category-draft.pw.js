import { expect, test } from '@playwright/test';

test('a book-save retry keeps a category selected while another category was being created', async ({
  page,
}) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'admin', userName: 'Admin', roles: ['Admin'] } },
    }),
  );
  await page.route('**/graphql', (route) => {
    const { variables, query } = route.request().postDataJSON();
    const data = query.includes('categories')
      ? {
          categories: {
            items: variables.title === 'History' ? [{ id: 'history-id', title: 'History' }] : [],
          },
        }
      : { authors: { items: [{ id: 'author-id', firstName: 'Jane', surname: 'Austen' }] } };

    return route.fulfill({ json: { data } });
  });
  let release;
  const waitForCreation = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/category/add', async (route) => {
    await waitForCreation;
    await route.fulfill({ json: { id: 'fantasy-id', title: 'Fantasy' } });
  });
  const submissions = [];
  await page.route('**/book/add', (route) => {
    submissions.push(route.request().postDataBuffer().toString('latin1'));

    return route.fulfill({ status: submissions.length === 1 ? 500 : 200, json: {} });
  });
  await page.goto('/admin/');
  await page.getByLabel('Название', { exact: true }).fill('Travel notes');
  await page.getByLabel('Описание', { exact: true }).fill('A description');
  const author = page.locator('#add-book_authors');
  await author.click();
  await author.fill('Jane');
  await page.getByTitle('Jane Austen').last().click();
  const genre = page.locator('#add-book_categories');
  await genre.click();
  await genre.fill('Fantasy');
  await page.getByText('Создать категорию: Fantasy', { exact: true }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
  });
  const submit = page.getByRole('button', { name: 'Добавить книгу', exact: true });
  const creating = page.waitForRequest('**/category/add');
  await submit.click();
  await creating;
  await genre.click();
  await genre.fill('History');
  await page.locator('.ant-select-item-option').getByText('History', { exact: true }).click();
  await expect(page.locator('.ant-select-selection-item[title="History"]')).toBeVisible();
  release();
  await expect(page.getByText('Не удалось сохранить книгу. Попробуйте ещё раз')).toBeVisible();
  await submit.click();
  await expect.poll(() => submissions.length).toBe(2);
  expect(submissions[1]).toContain('fantasy-id');
  expect(submissions[1]).toContain('history-id');
});
