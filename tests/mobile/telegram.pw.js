import { expect, test } from '@playwright/test';

const user = { id: 'reader', userName: 'Reader', email: 'reader@example.test', roles: [] };

async function mockTelegram(page) {
  await page.addInitScript(() => {
    window.Telegram = {
      WebApp: {
        initData: 'start_param=settings&hash=test',
        ready() {},
        expand() {},
        openLink(url) {
          window.browserLink = url;
        },
        onEvent(event, callback) {
          window[event] = callback;
        },
        offEvent(event) {
          delete window[event];
        },
      },
    };
  });
  await page.route('**/user/external', (route) => route.fulfill({ json: ['Google', 'Telegram'] }));
  await page.route('**/user/external/linkable', (route) => route.fulfill({ json: [] }));
  await page.route('**/user/telegram/settings', (route) =>
    route.fulfill({
      json: { linked: true, notifications: false, reminders: false, weekly: false },
    }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({ json: { data: { userById: { ...user, favoriteCategories: [] } } } }),
  );
}

test('fullscreen Telegram keeps the sidebar channel link in view', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Only desktop has a persistent sidebar');
  await mockTelegram(page);
  await page.route('**/user/telegram/login', (route) => route.fulfill({ json: { linked: true } }));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: user } }),
  );
  await page.goto('/#tgWebAppData=launch');
  const channel = page.getByRole('link', { name: 'Канал Book Activity в Telegram' });
  await expect(channel).toBeInViewport({ ratio: 1 });
  await page.addStyleTag({
    content: `
      :root { --tg-viewport-stable-height: 100vh; --tg-content-safe-area-inset-top: 56px; }
      main { min-height: 200vh; }
    `,
  });
  await expect(channel).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => window.scrollTo(0, 400));
  const profile = page.getByRole('link', { name: 'Открыть профиль: Reader' });
  expect((await profile.boundingBox()).y).toBeGreaterThanOrEqual(56);
  await expect(channel).toBeInViewport({ ratio: 1 });
});

test('a new Telegram reader chooses once and enters without email or password', async ({
  page,
}) => {
  await mockTelegram(page);
  const attempts = [];
  let storyRequests = 0;
  await page.route('**/api/stories', (route) => {
    storyRequests++;

    return route.fulfill({ json: [] });
  });
  await page.route('**/user/telegram/login', (route) => {
    const body = route.request().postDataJSON();
    attempts.push(body);

    return route.fulfill({
      json: { linked: body.createAccount === true, telegram: '@reader (42)' },
    });
  });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { ...user, email: null, hasPassword: false } },
    }),
  );
  await page.goto('/#tgWebAppData=launch');
  await expect(page.getByText('У вас уже есть аккаунт Book Activity?')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Уведомления' })).toHaveCount(0);
  const initData = 'start_param=settings&hash=test';
  expect(attempts).toEqual([{ initData }]);
  expect(storyRequests).toBe(0);
  await page.getByRole('button', { name: 'Нет, создать через Telegram' }).click();
  await expect(
    page
      .getByRole('group', { name: 'Способы входа' })
      .getByRole('button', { name: /Telegram Привязан/ }),
  ).toBeVisible();
  await expect.poll(() => storyRequests).toBeGreaterThan(0);
  expect(attempts).toEqual([{ initData }, { initData, createAccount: true }]);
  await expect(page).toHaveURL(/\/settings$/);
});

for (const navigation of ['route', 'anchors']) {
  test(`reloading after navigation (${navigation}) blocks a cookie for a different reader`, async ({
    page,
  }) => {
    await mockTelegram(page);
    await page.route('**/user/telegram/login', (route) =>
      route.fulfill({ json: { linked: true } }),
    );
    let reader = user;
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({ json: { success: true, result: reader } }),
    );
    await page.goto('/#tgWebAppData=launch');
    const library = page.getByText('Библиотека', { exact: true });
    if (navigation === 'route') {
      await library.click();
    } else {
      await expect(library).toBeVisible();
      await page.evaluate(() => {
        location.hash = 'reviews';
      });
      await page.evaluate(() => {
        location.hash = 'quotes';
      });
    }

    const destination = navigation === 'route' ? /\/books$/ : /\/settings#quotes$/;
    await expect(page).toHaveURL(destination);
    reader = { ...user, id: 'another' };
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Сеанс завершён' })).toBeVisible();
    await expect(page).toHaveURL(destination);
  });
}

test('password recovery keeps the Telegram choice and original destination', async ({ page }) => {
  await mockTelegram(page);
  await page.route('**/user/telegram/login', (route) =>
    route.fulfill({ json: { linked: false, telegram: '@reader (42)' } }),
  );
  await page.goto('/#tgWebAppData=launch');
  await page.getByRole('button', { name: 'Да, войти в свой аккаунт' }).click();
  await page.getByText('Забыли пароль?').click();
  await page.getByText('Вернуться ко входу').click();
  await expect(page.getByRole('button', { name: 'Вернуться к выбору аккаунта' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Создать аккаунт' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Вернуться к выбору аккаунта' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByText('У вас уже есть аккаунт Book Activity?')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Открыть заново в Telegram')).toBeVisible();
});

test('going back during password sign-in cannot start a competing signup', async ({ page }) => {
  await mockTelegram(page);
  await page.route('**/user/telegram/login', (route) =>
    route.fulfill({ json: { linked: false, telegram: '@reader (42)' } }),
  );
  let respond;
  const pending = new Promise((resolve) => {
    respond = resolve;
  });
  await page.route('**/user/authentication', async (route) => {
    await pending;
    await route.fulfill({ json: { success: true, result: { ...user, userId: user.id } } });
  });
  await page.goto('/#tgWebAppData=launch');
  await page.getByRole('button', { name: 'Да, войти в свой аккаунт' }).click();
  await page.getByLabel('Электронная почта').fill(user.email);
  await page.getByLabel('Пароль', { exact: true }).fill('Reader-password123');
  const sent = page.waitForRequest('**/user/authentication');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await sent;
  await page.goBack();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByLabel('Электронная почта')).toHaveCount(0);
  await expect(page.getByText('Нет, создать через Telegram')).toHaveCount(0);
  respond();
  await expect(page.getByText('@reader (42)')).toBeVisible();
});

test('an existing reader chooses sign-in and approves the Telegram link after login', async ({
  page,
}) => {
  await mockTelegram(page);
  await page.route('**/user/telegram/login', (route) =>
    route.fulfill({ json: { linked: false, telegram: '@reader (42)', browserRequest: 'proof' } }),
  );
  await page.route('**/user/authentication', (route) =>
    route.fulfill({ json: { success: true, result: { ...user, userId: user.id } } }),
  );
  const links = [];
  await page.route('**/user/telegram/link', (route) => {
    links.push(route.request().postDataJSON());

    return route.fulfill({ status: 204 });
  });
  await page.goto('/#tgWebAppData=launch');
  await page.getByRole('button', { name: 'Да, войти в свой аккаунт' }).click();
  await page.getByLabel('Электронная почта').fill(user.email);
  await page.getByLabel('Пароль', { exact: true }).fill('Reader-password123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByText('@reader (42)')).toBeVisible();
  expect(links).toHaveLength(0);
  await page.getByRole('button', { name: 'Связать аккаунты' }).click();
  await expect(
    page
      .getByRole('group', { name: 'Способы входа' })
      .getByRole('button', { name: /Telegram Привязан/ }),
  ).toBeVisible();
  expect(links).toEqual([{ userId: user.id, initData: 'start_param=settings&hash=test' }]);
});

test('returning from OAuth opens the original Telegram page without a second click', async ({
  page,
}) => {
  let logins = 0;
  let sessions = 0;
  let expired = false;
  await mockTelegram(page);
  await page.route('**/user/telegram/login', (route) =>
    route.fulfill({
      json: { linked: ++logins === 2, browserRequest: 'proof', telegram: '@reader' },
    }),
  );
  await page.route('**/user/getCurrentUser', (route) => {
    sessions++;

    return expired
      ? route.fulfill({ status: 401 })
      : route.fulfill({ json: { success: true, result: user } });
  });
  await page.goto('/#tgWebAppData=launch');
  await page.getByRole('button', { name: 'Да, войти в свой аккаунт' }).click();
  await page.getByRole('button', { name: 'Войти через Google' }).click();
  await expect.poll(() => page.evaluate(() => window.browserLink)).toContain('provider=Google');
  await page.evaluate(() => window.activated());
  await expect(page).toHaveURL(/\/settings$/);
  await expect(
    page
      .getByRole('group', { name: 'Способы входа' })
      .getByRole('button', { name: /Telegram Привязан/ }),
  ).toBeVisible();
  expect(sessions).toBe(1);
  expired = true;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText(/Сеанс завершён/)).toBeVisible();
  expect(sessions).toBe(2);
  expect(logins).toBe(2);
});

test('launching Telegram settings waits for the signed exchange and enables only the chosen message', async ({
  page,
}) => {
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
  await page.route('**/user/external', (route) => route.fulfill({ json: [] }));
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
  const methods = page.getByRole('group', { name: 'Способы входа' });
  const summary = methods.getByRole('button', { name: /Telegram Привязан/ });
  await expect(methods.getByText('Способы входа')).toBeVisible();
  await expect(summary).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText(user.email)).toBeInViewport();
  await page.reload();
  await expect(summary).toBeVisible();
  await expect(page).toHaveURL(/\/settings$/);
  await summary.press('Enter');
  await expect(page.getByRole('switch')).toHaveCount(0);
  await page.getByRole('button', { name: 'Разрешить сообщения' }).click();
  await page.getByText('По понедельникам в 09:00 UTC').click();
  await expect(page.getByRole('switch', { name: /Статистика чтения/ })).toBeChecked();
  await expect
    .poll(() => saves)
    .toEqual([{ notifications: false, reminders: false, weekly: true }]);
  await expect(summary).toContainText('1 из 3');
  const panel = page.getByRole('tabpanel');
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await summary.click();
  await expect(page.getByRole('switch')).toHaveCount(0);
  expect(exchanges).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a browser reader explicitly creates a Telegram account before returning to settings', async ({
  page,
}) => {
  const nonce = '0123456789abcdef0123456789abcdef';
  const registrations = [];
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: registrations.length ? { ...user, email: null } : null },
    }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({ json: { data: { userById: { ...user, favoriteCategories: [] } } } }),
  );
  await page.route('**/user/external', (route) => route.fulfill({ json: ['Telegram'] }));
  await page.route('**/user/external/Telegram/login', (route) =>
    route.fulfill({ json: { url: `/login?telegramSignup=${nonce}&returnTo=%2Fsettings` } }),
  );
  await page.route('**/user/telegram/register', (route) => {
    registrations.push(route.request().postDataJSON());

    return route.fulfill({ status: 204 });
  });
  await page.goto('/login?returnTo=%2Fsettings');
  await page.getByRole('button', { name: 'Войти через Telegram' }).click();
  await expect(page.getByText('У вас уже есть аккаунт Book Activity?')).toBeVisible();
  expect(registrations).toEqual([]);
  await page.getByRole('button', { name: 'Нет, создать через Telegram' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('tab', { name: 'Аккаунт' })).toBeVisible();
  expect(registrations).toEqual([{ nonce }]);
});

test('an expired browser signup lets the reader restart Telegram login', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/user/external', (route) => route.fulfill({ json: ['Telegram'] }));
  await page.route('**/user/telegram/register', (route) =>
    route.fulfill({ status: 400, json: { errorCode: 1003 } }),
  );
  await page.goto('/login?telegramSignup=0123456789abcdef0123456789abcdef&returnTo=/settings');
  await page.getByRole('button', { name: 'Нет, создать через Telegram' }).click();
  await expect(page.getByText('Не удалось завершить вход. Попробуйте ещё раз.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти через Telegram' })).toBeVisible();
  expect(page.url()).not.toContain('telegramSignup');
});
