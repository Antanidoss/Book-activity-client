import { test, expect } from '@playwright/test';

test('personal shelves stay beside reading statuses after drag, reload and deletion', async ({
  page,
  isMobile,
}) => {
  const id = '771e443f-20e9-4564-b224-e09e340f5100';
  const shelves = [];
  let order = ['Reading', 'Finished', 'Want to read'];
  const title = 'Книги на лето';
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'reader', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/api/diary/time-zone', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/reader/timer', (route) => route.fulfill({ status: 204 }));
  await page.route('**/shelves/layout', (route) => route.fulfill({ json: { shelves, order } }));
  await page.route('**/shelves', (route) => {
    shelves.push({ id, name: route.request().postDataJSON().name });
    order.push(id);

    return route.fulfill({ json: { id } });
  });
  await page.route('**/shelves/order', (route) => {
    order = route.request().postDataJSON();

    return route.fulfill({ status: 204 });
  });
  await page.route('**/shelves/' + id, (route) => {
    if (route.request().method() === 'DELETE') {
      shelves.pop();
      order = order.filter((key) => key !== id);
    } else shelves[0].name = route.request().postDataJSON().name;

    return route.fulfill({ status: 204 });
  });
  await page.route('**/graphql', (route) => {
    const { variables } = route.request().postDataJSON();
    const book = {
      id: 'plan',
      title: variables?.shelfId === id ? 'Летняя книга' : 'Вся библиотека',
      imageDataBase64: null,
    };
    const items = [{ id: null, book }];

    return route.fulfill({
      json: {
        data: {
          notifications: { items: [], totalCount: 0 },
          activeBooks: { items, totalCount: items.length },
        },
      },
    });
  });
  await page.goto('/activeBooks');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const dialog = page.getByRole('dialog');
  const tab = (name) => page.getByRole('radio', { name, exact: true });
  await button('Создать полку').click();
  await dialog.getByLabel('Название полки').fill(title);
  await dialog.getByRole('button', { name: 'Создать полку' }).click();
  await expect(tab(title)).toBeChecked();
  await expect(page.getByRole('heading', { name: 'Летняя книга' })).toBeVisible();
  if (isMobile) {
    await tab(title).press('Alt+ArrowLeft');
  } else {
    await button('Действия с полкой ' + title).dragTo(tab('Буду читать'));
  }

  await expect.poll(() => order.indexOf(id)).toBe(2);
  await page.reload();
  await expect(page.getByRole('radio').nth(3)).toHaveAccessibleName(title);
  await tab(title).click();
  await button('Действия с полкой ' + title).click();
  await page.getByRole('menuitem', { name: 'Переименовать полку' }).click();
  await dialog.getByLabel('Название полки').fill('Лето');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(tab('Лето')).toBeChecked();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
  await button('Действия с полкой Лето').click();
  await page.getByRole('menuitem', { name: 'Удалить полку' }).click();
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(tab('Все')).toBeChecked();
  await expect(tab('Лето')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Вся библиотека' })).toBeVisible();
});
