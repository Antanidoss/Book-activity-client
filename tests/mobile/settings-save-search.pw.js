import { expect, test } from '@playwright/test';

const reader = { id: 'me', userName: 'Reader', roles: [] };
test.beforeEach(async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: reader } }),
  );
  await page.route('**/activeBookStatistic/getActiveBooksStatic**', (route) =>
    route.fulfill({ json: { books: [], readingProgressCalendar: [] } }),
  );
  await page.route('**/graphql', (route) => {
    const { variables } = route.request().postDataJSON();
    if (variables?.title === 'Astronomy')
      return route.fulfill({ json: { errors: [{ message: 'Lookup unavailable' }] } });

    return route.fulfill({
      json: {
        data: {
          notifications: { totalCount: 0, items: [] },
          books: { totalCount: 0, items: [] },
          categories: { items: [{ id: 'h', title: 'History' }] },
          userById: {
            ...reader,
            firstName: '',
            lastName: '',
            description: '',
            avatarDataBase64: null,
            favoriteCategories: [],
            subscribersCount: 0,
            subscriptionsCount: 0,
            isSubscribed: false,
          },
        },
      },
    });
  });
});

test('finishing a settings save leaves the reader on the page they opened', async ({ page }) => {
  await page.route('**/user/update', (route) =>
    route.fulfill({ status: 200, json: { success: true } }),
  );
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/user/favorite-categories', async (route) => {
    await pending;
    await route.fulfill({ status: 204 });
  });
  await page.goto('/settings');
  await page.getByLabel('Псевдоним').fill('BookReader');
  const saving = page.waitForRequest('**/user/favorite-categories');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await saving;
  if (page.viewportSize().width < 992)
    await page.getByRole('button', { name: 'Открыть меню навигации' }).click();
  await page.getByRole('menuitem', { name: 'Библиотека' }).click();
  await expect(page).toHaveURL(/\/books$/);
  const completed = page.waitForEvent('requestfinished', (request) =>
    request.url().endsWith('/user/favorite-categories'),
  );
  release();
  await completed;
  // Let React commit the navigation triggered by the save callback, if any.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect(page).toHaveURL(/\/books$/);
  await expect(
    page.getByRole('searchbox', { name: 'Поиск книг по названию, автору, ISBN или метке' }),
  ).toBeVisible();
});

test('the single Telegram row links in the browser and keeps bot settings after the redirect', async ({
  page,
}) => {
  let linked = false;
  await page.route('**/user/telegram/settings', (route) =>
    route.fulfill({ json: { linked, notifications: false, reminders: false, weekly: false } }),
  );
  await page.route('**/user/external', (route) => route.fulfill({ json: ['Telegram'] }));
  await page.route('**/user/external/linkable', (route) => route.fulfill({ json: ['Telegram'] }));
  await page.route('**/user/external/Telegram/link', (route) => {
    expect(route.request().method()).toBe('POST');
    linked = true;

    return route.fulfill({ json: { url: '/settings?external=success' } });
  });
  await page.goto('/settings');
  await page.getByRole('tab', { name: 'Аккаунт' }).click();
  const methods = page.getByRole('group', { name: 'Способы входа' });
  await methods.getByRole('button', { name: 'Привязать Telegram' }).click();
  await expect(page).toHaveURL(/\/settings\?external=success$/);
  await methods.getByRole('button', { name: /Telegram Привязан/ }).click();
  await expect(methods.getByText('Telegram', { exact: true })).toHaveCount(1);
  await expect(methods.getByRole('button', { name: 'Бот уже запущен' })).toBeVisible();
});

test('profile and account keep drafts and fit a narrow screen', async ({ page }) => {
  const email = 'long-address-for-testing-settings-on-a-small-phone@example.org';
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { ...reader, email } } }),
  );
  await page.route('**/user/telegram/settings', (route) =>
    route.fulfill({
      json: { linked: false, notifications: false, reminders: false, weekly: false },
    }),
  );
  await page.route('**/user/external', (route) => route.fulfill({ json: ['Google', 'Yandex'] }));
  await page.route('**/user/external/linkable', (route) => route.fulfill({ json: ['Google'] }));
  await page.goto('/settings');
  await page.getByLabel('О себе').fill('Люблю читать');
  await page.getByRole('combobox', { name: 'Любимые категории' }).click();
  await page.locator('.ant-select-item-option').getByText('History').click();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Аккаунт' }).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole('button', { name: 'Изменить почту' }).click();
  await page.getByLabel('Новая почта').fill('reader@example.org');
  const methods = page.getByRole('group', { name: 'Способы входа' });
  await expect(methods.getByRole('button', { name: 'Привязать Google' })).toBeVisible();
  await expect(methods.getByText('Яндекс ID', { exact: true })).toBeVisible();
  await expect(methods.getByRole('link', { name: /Привязать Telegram/ })).toBeVisible();
  await expect(page.getByText('Привязан', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Привязать Яндекс ID' })).toHaveCount(0);
  const panel = page.getByRole('tabpanel');
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('tab', { name: 'Профиль' }).click();
  await expect(page.getByLabel('О себе')).toHaveValue('Люблю читать');
  await expect(page.getByText('1 из 3')).toBeVisible();
  await page.getByRole('tab', { name: 'Аккаунт' }).click();
  await expect(page.getByLabel('Новая почта')).toHaveValue('reader@example.org');
});

test('favorite genre search clears stale suggestions when the new lookup fails', async ({
  page,
}) => {
  await page.goto('/settings');
  const search = page.getByRole('combobox', { name: 'Любимые категории' });
  await search.click();
  const previous = page.locator('.ant-select-item-option').getByText('History', { exact: true });
  await expect(previous).toBeVisible();
  const lookup = page.waitForResponse(
    (response) =>
      response.url().endsWith('/graphql') &&
      response.request().postDataJSON()?.variables?.title === 'Astronomy',
  );
  await search.fill('Astronomy');
  expect((await (await lookup).json()).errors).toHaveLength(1);
  await expect(page.getByText('Не удалось загрузить категории', { exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'History', exact: true })).toHaveCount(0);
});
