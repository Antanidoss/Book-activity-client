import { expect, test } from '@playwright/test';
import { selectAdminSection } from './admin-navigation';

test('a reader requests a missing book and an administrator completes the catalog form', async ({
  page,
  isMobile,
}) => {
  let admin = false;
  let submitted;
  let created;
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: {
        success: true,
        result: {
          id: admin ? 'admin' : 'reader',
          userName: 'Tester',
          roles: admin ? ['Admin'] : [],
        },
      },
    }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          books: { items: [], totalCount: 0 },
          notifications: { items: [], totalCount: 0 },
          authors: { items: [{ id: 'author-id', firstName: 'Станислав', surname: 'Лем' }] },
          categories: { items: [{ id: 'category-id', title: 'Фантастика' }] },
        },
      },
    }),
  );
  await page.route('**/book-requests', (route) => {
    submitted = route.request().postDataJSON();

    return route.fulfill({ status: 204 });
  });
  await page.route('**/book-requests?skip=0', (route) =>
    route.fulfill({
      json: {
        items: created
          ? []
          : [{ ...submitted, id: 'request-id', submittedAt: '2026-12-14T12:00:00Z' }],
        hasMore: false,
      },
    }),
  );
  await page.route('**/book-requests/request-id/create', (route) => {
    created = route.request().postDataBuffer().toString('utf8');

    return route.fulfill({ status: 204 });
  });

  await page.goto('/books');
  const trigger = page.getByRole('button', { name: 'Нет моей книги' });
  const search = page.getByRole('searchbox', {
    name: 'Поиск книг по названию, автору, ISBN или метке',
  });
  if (isMobile) await expect(search).toHaveCSS('font-size', '16px');
  await search.fill('Солярис');
  const dialog = page.getByRole('dialog', { name: 'Заявка на добавление книги' });
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(search).toBeVisible();
  await expect(dialog.getByLabel('Название', { exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(search).toHaveValue('Солярис');
  await trigger.click();
  await dialog.getByLabel('Название', { exact: true }).fill('Солярис');
  await page.getByLabel('Автор', { exact: true }).fill('Станислав Лем');
  await page.getByLabel('ISBN', { exact: true }).fill('9780306406157');
  await page.getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(page).toHaveURL(/\/books$/);
  expect(submitted).toEqual({ title: 'Солярис', author: 'Станислав Лем', isbn: '9780306406157' });

  admin = true;
  await page.goto('/admin/');
  await selectAdminSection(page, 'Заявки на добавление книг');
  await page.getByRole('button', { name: 'Создать книгу' }).click();
  const panel = page.getByRole('region', { name: 'Заявки на добавление книг' });
  await expect(panel.getByLabel('Название', { exact: true })).toHaveValue('Солярис');
  await panel.getByLabel('Описание').fill('Роман о первом контакте.');
  const authors = panel.getByRole('combobox', { name: /Авторы/ });
  if (isMobile) await expect(authors).toHaveCSS('font-size', '16px');
  await authors.click();
  await authors.fill('Лем');
  await page.locator('.ant-select-item-option').getByText('Станислав Лем').click();
  const categories = panel.getByRole('combobox', { name: /Категории/ });
  await categories.click();
  await categories.fill('Фантастика');
  await page.locator('.ant-select-item-option').getByText('Фантастика', { exact: true }).click();
  await panel.locator('input[type=file]').setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
  });
  await panel.getByRole('button', { name: 'Добавить книгу', exact: true }).click();
  await expect(panel.getByText('Нет заявок на рассмотрении')).toBeVisible();
  for (const value of ['Солярис', '9780306406157', 'author-id', 'category-id', 'cover.png']) {
    expect(created).toContain(value);
  }
});
