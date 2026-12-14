import { expect, test } from '@playwright/test';

test('double clicking remove while a notification is pending sends one deletion', async ({
  page,
}) => {
  let notifications = [{ id: 'n1', description: 'Reading reminder', fromUser: null }];
  let removeCalls = 0;
  let resume;
  const pending = new Promise((resolve) => {
    resume = resolve;
  });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          activeBooks: { items: [], totalCount: 0 },
          notifications: { items: notifications, totalCount: notifications.length },
        },
      },
    }),
  );
  await page.route('**/userNotification/remove?notificationId=n1', async (route) => {
    removeCalls++;
    await pending;
    notifications = [];
    await route.fulfill({ status: 204 });
  });
  await page.goto('/activeBooks');
  await page.getByRole('button', { name: 'Уведомления' }).click();
  await page.getByRole('button', { name: 'Удалить уведомление' }).dblclick();
  await expect.poll(() => removeCalls).toBeGreaterThan(0);
  resume();
  await expect(page.getByText('Уведомлений пока нет')).toBeVisible();
  expect(removeCalls).toBe(1);
});
