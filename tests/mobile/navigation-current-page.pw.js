import { expect, test } from '@playwright/test';

test('choosing the current page dismisses mobile navigation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({ json: { data: { books: { items: [], totalCount: 0 } } } }),
  );
  await page.goto('/books');
  await page.getByRole('button', { name: 'Открыть меню навигации' }).click();
  const menu = page.getByRole('dialog');
  await menu.getByRole('menuitem', { name: 'Библиотека' }).click();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/\/books$/);
});
