import { expect, test } from '@playwright/test';

test('notification sender and remove action both fit within the viewport', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          books: { items: [], totalCount: 0 },
          notifications: {
            totalCount: 1,
            items: [
              {
                id: 'n1',
                description: 'Reading update',
                fromUser: { id: 'sender', avatarDataBase64: null },
              },
            ],
          },
        },
      },
    }),
  );
  await page.goto('/books');
  await page.getByRole('button', { name: 'Уведомления' }).click();
  const sender = page.locator('a[href="/profile?userId=sender"]');
  const remove = page.getByRole('button', { name: 'Удалить уведомление' });
  await expect(sender).toBeVisible();
  await expect(remove).toBeVisible();
  for (const action of [sender, remove]) {
    await expect
      .poll(async () => {
        const bounds = await action.boundingBox();

        return !!bounds && bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize().width;
      })
      .toBe(true);
  }
});
