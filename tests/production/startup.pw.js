import { test, expect } from '@playwright/test';

test('production build opens the login page without startup errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );

  await page.goto('/login');
  await expect(page.locator('main').getByText('Welcome back').first()).toBeVisible();
  expect(errors).toEqual([]);
});

for (const provider of ['Google', 'Yandex']) {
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
    await page.getByRole('checkbox', { name: 'Remember me' }).uncheck();
    const sent = page.waitForRequest(
      (request) =>
        request.url().endsWith(`/user/external/${provider}/login`) && request.method() === 'POST',
    );
    await page.getByRole('button', { name: `Sign in with ${provider}` }).click();
    expect(Object.fromEntries(new URLSearchParams((await sent).postData()))).toEqual({
      rememberMe: 'false',
      returnTo: '/activeBooks',
    });
    await expect(page).toHaveURL(authorize);
  });
}
