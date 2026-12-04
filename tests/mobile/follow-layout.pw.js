import { test, expect } from '@playwright/test';

test('follow buttons align for short and long reader names', async ({ page }) => {
  await page.route('**/user/getCurrentUser', route => route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }));
  await page.route('**/graphql', route => route.fulfill({ json: { data: {
    notifications: { items: [], totalCount: 0 }, quotes: { items: [], totalCount: 0 },
    userById: { id: 'me', userName: 'Reader', description: '', avatarDataBase64: null, subscribersCount: 2, subscriptionsCount: 2, isSubscribed: false, activeBooks: [] },
    followUsers: { items: [
      { id: 'a', userName: 'Nastya', avatarDataBase64: null, isSubscribed: true },
      { id: 'b', userName: 'AveryLongReaderNameWithoutSpaces', avatarDataBase64: null, isSubscribed: true },
    ], totalCount: 2 },
  } } }));
  await page.route('**/activeBookStatistic/getActiveBooksStatic**', route => route.fulfill({ json: { readingCalendar: [], readingProgressCalendar: [], books: [], averagePagesReadPerDay: 0, averagePagesReadPerWeek: 0, averagePagesReadPerMouth: 0, numberPagesReadPerYear: 0 } }));
  await page.goto('/profile');
  await page.getByRole('button', { name: '2 following' }).click();
  const dialog = page.getByRole('dialog');
  const buttons = dialog.getByRole('button', { name: 'Unsubscribe' });
  await expect(buttons).toHaveCount(2);
  await expect(dialog).toHaveCSS('opacity', '1');
  await page.waitForTimeout(500);
  const first = await buttons.nth(0).boundingBox();
  const second = await buttons.nth(1).boundingBox();
  const dialogBox = await dialog.boundingBox();
  expect(Math.abs(first.x - second.x)).toBeLessThan(1);
  expect(first.x + first.width).toBeLessThanOrEqual(dialogBox.x + dialogBox.width);
  expect(dialogBox.x + dialogBox.width - first.x - first.width).toBeLessThan(40);
});

