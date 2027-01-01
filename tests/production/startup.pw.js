import { test, expect } from '@playwright/test';

test('old Render links keep the requested book, query and fragment on the new domain', async ({
  page,
  request,
}) => {
  const response = await request.get('/books');
  const path = '/book?bookId=42&returnTo=%2Fbooks#review';
  await page.route('https://book-activity-client.onrender.com/**', (route) =>
    route.request().isNavigationRequest() ? route.fulfill({ response }) : route.abort(),
  );
  await page.route('https://book-activity.app/**', (route) => route.fulfill({ body: 'Catalog' }));
  await page.goto('https://book-activity-client.onrender.com' + path, { waitUntil: 'commit' });
  await expect(page).toHaveURL('https://book-activity.app' + path);
});

test('the default dark theme paints before the application starts', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto('/login');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(23, 33, 43)');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#17212b');
  await expect(page.locator('#root')).toBeEmpty();
});

test('a saved light theme paints before the application starts', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('book-activity-theme', 'light'));
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto('/login');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#102542');
  await expect(page.locator('#root')).toBeEmpty();
});

test('production build opens the login page without startup errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );

  await page.goto('/login');
  await expect(page.locator('main').getByText('С возвращением').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('provider icons stay square and show the action on keyboard focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/user/external', (route) =>
    route.fulfill({ json: ['Google', 'Yandex', 'Telegram'] }),
  );
  await page.goto('/login');
  await page.getByRole('button', { name: 'Войти через Google' }).focus();

  for (const provider of ['Google', 'Yandex', 'Telegram']) {
    const name = `Войти через ${provider === 'Yandex' ? 'Яндекс ID' : provider}`;
    const button = page.getByRole('button', { name });
    await expect(button).toBeFocused();
    await expect(page.getByRole('tooltip', { name })).toBeVisible();
    await expect(button.locator('img')).toHaveCSS('width', '40px');
    await expect(button.locator('img')).toHaveCSS('height', '40px');
    await page.keyboard.press('Tab');
  }
});

for (const provider of ['Google', 'Yandex', 'Telegram']) {
  test(`starts ${provider} sign-in from the login page`, async ({ page }) => {
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({ json: { success: true, result: null } }),
    );
    await page.route('**/user/external', (route) => route.fulfill({ json: [provider] }));
    const authorize = 'https://identity.example.test/authorize';
    await page.route(authorize, (route) => route.fulfill({ body: 'Provider sign-in' }));
    await page.route(`**/user/external/${provider}/login`, (route) =>
      route.fulfill({ json: { url: authorize } }),
    );

    await page.goto('/login?returnTo=%2FactiveBooks');
    await page.getByRole('checkbox', { name: 'Запомнить меня' }).uncheck();
    const sent = page.waitForRequest(
      (request) =>
        request.url().endsWith(`/user/external/${provider}/login`) && request.method() === 'POST',
    );
    await page
      .getByRole('button', {
        name: `Войти через ${provider === 'Yandex' ? 'Яндекс ID' : provider}`,
      })
      .click();
    expect(Object.fromEntries(new URLSearchParams((await sent).postData()))).toEqual({
      rememberMe: 'false',
      returnTo: '/activeBooks',
    });
    await expect(page).toHaveURL(authorize);
  });
}
