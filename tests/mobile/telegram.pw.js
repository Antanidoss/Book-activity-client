import { expect, test } from '@playwright/test';

test('launching Telegram settings waits for the signed exchange and enables only the chosen message', async ({
  page,
}) => {
  const user = { id: 'reader', userName: 'Reader', email: 'reader@example.test', roles: [] };
  const initData = 'start_param=settings&hash=test';
  let exchanges = 0;
  const saves = [];
  await page.route('https://telegram.org/js/telegram-web-app.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.Telegram = { WebApp: {
        initData: new URLSearchParams(location.hash.slice(1)).get('tgWebAppData'),
        ready() {}, expand() {}, requestWriteAccess(callback) { callback(true); }
      }};`,
    }),
  );
  await page.route('**/user/telegram/login', (route) => {
    expect(route.request().postDataJSON()).toEqual({ initData });
    exchanges++;

    return route.fulfill({ json: { linked: true } });
  });
  await page.route('**/user/getCurrentUser', (route) => {
    expect(exchanges).toBe(1);

    return route.fulfill({ json: { success: true, result: user } });
  });
  await page.route('**/user/external/linkable', (route) => route.fulfill({ json: [] }));
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          userById: { ...user, favoriteCategories: [] },
          notifications: { totalCount: 0, items: [] },
        },
      },
    }),
  );
  await page.route('**/user/telegram/settings', (route) => {
    if (route.request().method() === 'PUT') {
      saves.push(route.request().postDataJSON());

      return route.fulfill({ status: 204 });
    }

    return route.fulfill({
      json: { linked: true, notifications: false, reminders: false, weekly: false },
    });
  });
  await page.goto('/#tgWebAppData=' + encodeURIComponent(initData));
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole('button', { name: 'Разрешить сообщения' }).click();
  await page.getByRole('switch', { name: /Статистика чтения/ }).click();
  await expect
    .poll(() => saves)
    .toEqual([{ notifications: false, reminders: false, weekly: true }]);
  expect(exchanges).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
