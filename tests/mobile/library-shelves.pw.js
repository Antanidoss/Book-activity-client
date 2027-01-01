import { test, expect } from '@playwright/test';

test('personal shelves stay beside reading statuses after drag, reload and deletion', async ({
  page,
  isMobile,
}) => {
  const id = '771e443f-20e9-4564-b224-e09e340f5100';
  const shelves = [];
  let order = ['All', 'Reading', 'Finished', 'Want to read'];
  const title = isMobile ? 'Книги на лето' : 'Очень длинное название полки с книгами на лето';
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'reader', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/api/diary/time-zone', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/reader/timer', (route) => route.fulfill({ status: 204 }));
  await page.route('**/shelves/layout', (route) =>
    route.fulfill({
      json: {
        shelves,
        order: order.filter((key) => key !== 'All'),
        allIndex: order.indexOf('All'),
      },
    }),
  );
  await page.route('**/shelves', (route) => {
    shelves.push({ id, ...route.request().postDataJSON() });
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
    } else Object.assign(shelves[0], route.request().postDataJSON());

    return route.fulfill({ status: 204 });
  });
  const requests = [];
  await page.route('**/graphql', (route) => {
    const { query, variables } = route.request().postDataJSON();
    if (query.includes('libraryPage(')) requests.push(variables);
    const book = {
      id: 'plan',
      title: variables?.shelfId === id ? 'Летняя книга' : 'Вся библиотека',
      coverUrl: null,
    };
    const items = [{ id: null, hasFile: false, book }];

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
  const visibility = dialog.getByRole('switch', { name: 'Показывать полку всем' });
  const tab = (name) => page.getByRole('radio', { name, exact: true });
  await button('Создать полку').click();
  await expect(dialog).toHaveCSS('opacity', '1');
  await dialog.getByLabel('Название полки').fill(title);
  await expect(visibility).not.toBeChecked();
  await visibility.click();
  await dialog.getByRole('button', { name: 'Создать полку' }).click();
  await expect(tab(title)).toBeChecked();
  expect(shelves[0].isPublic).toBe(true);
  await expect(page.getByRole('heading', { name: 'Летняя книга' })).toBeVisible();
  const shelf = tab(title);
  const neighbor = tab('Буду читать');
  const start = await shelf.boundingBox();
  const before = await neighbor.boundingBox();
  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  const session = isMobile && (await page.context().newCDPSession(page));
  const touch = (type, offset) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: offset === undefined ? [] : [{ x: x + offset, y }],
    });
  if (isMobile) {
    await touch('touchStart', 0);
    await expect(shelf).toHaveCSS('cursor', 'grabbing');
    await touch('touchMove', -35);
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 35, y, { steps: 5 });
  }

  await expect.poll(async () => (await shelf.boundingBox()).x).toBeCloseTo(start.x - 35, 0);
  if (isMobile) await touch('touchMove', -105);
  else await page.mouse.move(x - 105, y, { steps: 5 });
  await expect.poll(async () => (await neighbor.boundingBox()).x).toBeGreaterThan(before.x + 60);
  expect(order.indexOf(id)).toBe(4);
  if (isMobile) await touch('touchEnd');
  else await page.mouse.up();

  await expect.poll(() => order.indexOf(id)).toBe(3);
  await page.reload();
  await expect(page.getByRole('radio').nth(3)).toHaveAccessibleName(title);
  const row = page.getByRole('radiogroup');
  if (isMobile) {
    const reading = await tab('Читаю').boundingBox();
    const finger = reading.x + reading.width / 2;
    await touch('touchStart', finger - x);
    await expect(tab('Читаю')).toHaveCSS('cursor', 'grabbing');
    await touch('touchEnd');
    await expect(tab('Все')).toBeChecked();
    await touch('touchStart', finger - x);
    await touch('touchMove', finger - x - 35);
    await touch('touchMove', finger - x - 60);
    await touch('touchEnd');
    await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    expect(order.indexOf(id)).toBe(3);
    await shelf.scrollIntoViewIfNeeded();
    const current = await shelf.boundingBox();
    await touch('touchStart', current.x + current.width / 2 - x);
    await expect(shelf).toHaveCSS('cursor', 'grabbing');
    await touch('touchMove', (await row.boundingBox()).x + 5 - x);
    await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBe(0);
    await touch('touchEnd');
  } else {
    const current = await shelf.boundingBox();
    await page.mouse.move(current.x + current.width / 2, current.y + current.height / 2);
    await page.mouse.down();
    await page.mouse.move(current.x + current.width / 2 - 20, current.y + current.height / 2, {
      steps: 3,
    });
    await page.mouse.up();
    await expect(tab('Все')).toBeChecked();
    const reading = tab('Читаю');
    const first = await reading.boundingBox();
    await shelf.hover();
    await page.mouse.down();
    await page.mouse.move((await tab('Все').boundingBox()).x, first.y + first.height / 2, {
      steps: 5,
    });
    await expect.poll(async () => (await reading.boundingBox()).x).toBeGreaterThan(first.x + 60);
    await page.mouse.up();
  }

  await expect.poll(() => order.indexOf(id)).toBe(0);
  await expect(tab('Все')).toBeChecked();
  await expect(page.getByRole('radio').first()).toHaveAccessibleName(title);
  await page.locator('[data-tour-nav="/feed"]:visible').click();
  await expect(tab(title)).toHaveCount(0);
  requests.length = 0;
  await page.locator('[data-tour-nav="/activeBooks"]:visible').click();
  await expect(tab(title)).toBeChecked();
  await expect(page.getByRole('heading', { name: 'Летняя книга' })).toBeVisible();
  expect(requests.map((variables) => variables.shelfId)).toEqual([id]);
  await button('Действия с полкой Все').click();
  await expect(
    page.getByRole('menuitem', { name: /Редактировать полку|Удалить полку/ }),
  ).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Переместить влево' }).click();
  await expect.poll(() => order.indexOf('All')).toBe(0);
  await expect(tab(title)).toBeChecked();
  await button('Действия с полкой ' + title).click();
  await page.getByRole('menuitem', { name: 'Редактировать полку' }).click();
  await expect(dialog).toHaveCSS('opacity', '1');
  await expect(visibility).toBeChecked();
  await visibility.click();
  await dialog.getByLabel('Название полки').fill('Лето');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(tab('Лето')).toBeChecked();
  expect(shelves[0].isPublic).toBe(false);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
  await button('Действия с полкой Лето').click();
  await page.getByRole('menuitem', { name: 'Удалить полку' }).click();
  await expect(dialog).toHaveCSS('opacity', '1');
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(tab('Все')).toBeChecked();
  await expect(tab('Лето')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Вся библиотека' })).toBeVisible();

  const all = tab('Все');
  const position = await all.boundingBox();
  const target = await tab('Читаю').boundingBox();
  const center = position.x + position.width / 2;
  const destination = target.x + target.width;
  if (isMobile) {
    await touch('touchStart', center - x);
    await expect(all).toHaveCSS('cursor', 'grabbing');
    await touch('touchMove', destination - x);
    await touch('touchEnd');
  } else {
    await page.mouse.move(center, y);
    await page.mouse.down();
    await page.mouse.move(destination, y, { steps: 5 });
    await page.mouse.up();
  }

  await expect.poll(() => order.indexOf('All')).toBe(1);
  await page.reload();
  await expect(page.getByRole('radio').nth(1)).toHaveAccessibleName('Все');
  await expect(tab('Читаю')).toBeChecked();
  await expect.poll(() => requests.at(-1)?.withFullRead).toBe(false);
});
