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
