import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({ json: { data: { books: { items: [], totalCount: 0 } } } }),
  );
});

test('dark by default, manual override, navigation and reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/books');
  const toggle = page.getByRole('button', { name: 'Тёмная тема' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('header')).toHaveCSS('background-color', 'rgb(36, 49, 64)');
  if (page.viewportSize().width < 768) {
    await page.getByRole('button', { name: 'Фильтры книг' }).click();
    await expect(page.locator('.ant-drawer-content:visible')).toHaveCSS(
      'background-color',
      'rgb(41, 57, 72)',
    );
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  } else {
    await expect(page.getByRole('button', { name: 'Рейтинг' })).toBeVisible();
  }

  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/login');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Электронная почта')).toHaveCSS('color', 'rgb(237, 243, 248)');
  for (const button of await page.locator('header').getByRole('button').all())
    await expect(button).toBeInViewport({ ratio: 1 });
});

test('switch works with unavailable browser storage', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = Storage.prototype.getItem = () => {
      throw new Error('Storage unavailable');
    };
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/login');
  const toggle = page.getByRole('button', { name: 'Тёмная тема' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Электронная почта')).toHaveCSS('color', 'rgb(237, 243, 248)');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});
