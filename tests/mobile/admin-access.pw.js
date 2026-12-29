import { test, expect } from '@playwright/test';

test('an existing administrator session is signed out without a warning page', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'admin', userName: 'Admin', roles: ['Admin'] } },
    }),
  );
  let logoutCount = 0;
  await page.route('**/user/logout', (route) => {
    logoutCount += 1;

    return route.fulfill({ status: 204 });
  });
  await page.route('**/graphql', (route) =>
    route.fulfill({ json: { data: { books: { items: [], totalCount: 0 } } } }),
  );
  await page.goto('/books');
  await expect.poll(() => logoutCount, { timeout: 15000 }).toBe(1);
  await expect(page.getByRole('radiogroup', { name: 'Раздел библиотеки' })).toBeVisible({
    timeout: 15000,
  });
  await expect(
    page.getByText('An administrator account can only use the administration app.'),
  ).toHaveCount(0);
});

test('a rejected administrator login shows the normal invalid credentials message', async ({
  page,
}) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: false, result: null } }),
  );
  await page.route('**/user/external', (route) => route.fulfill({ json: [] }));
  await page.route('**/user/authentication', (route) =>
    route.fulfill({ json: { success: false, errorCode: 1002 } }),
  );
  await page.goto('/login');
  await page.getByLabel('Электронная почта').fill('admin@example.com');
  await page.getByLabel('Пароль').fill('password');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByText('Неверная почта или пароль.')).toBeVisible();
});
