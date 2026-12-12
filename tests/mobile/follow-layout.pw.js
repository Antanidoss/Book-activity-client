import { test, expect } from '@playwright/test';
import catalogue from '../../src/data/achievements.json' with { type: 'json' };

test.beforeEach(async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/api/feed/posts/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          notifications: { items: [], totalCount: 0 },
          quotes: { items: [], totalCount: 0 },
          reading: { items: [], totalCount: 0 },
          finished: { items: [], totalCount: 0 },
          wanted: { items: [], totalCount: 0 },
          userById: {
            id: 'me',
            userName: 'Reader',
            description: '',
            avatarDataBase64: null,
            subscribersCount: 2,
            subscriptionsCount: 2,
            isSubscribed: false,
            activeBooks: [],
          },
          followUsers: {
            items: [
              { id: 'a', userName: 'Nastya', avatarDataBase64: null, isSubscribed: true },
              {
                id: 'b',
                userName: 'AveryLongReaderNameWithoutSpaces',
                avatarDataBase64: null,
                isSubscribed: true,
              },
            ],
            totalCount: 2,
          },
        },
      },
    }),
  );
  await page.route('**/activeBookStatistic/getActiveBooksStatic**', (route) =>
    route.fulfill({
      json: {
        readingCalendar: [],
        readingProgressCalendar: [],
        books: [],
        averagePagesReadPerDay: 0,
        averagePagesReadPerWeek: 0,
        averagePagesReadPerMouth: 0,
        numberPagesReadPerYear: 0,
      },
    }),
  );
  const earnedIds = catalogue.slice(0, 5).map((badge) => badge.id);
  await page.route('**/api/achievements/me', (route) =>
    route.fulfill({
      json: { earnedIds, featuredIds: earnedIds.slice(0, 4) },
    }),
  );
  await page.goto('/profile');
});

test('follow buttons align for short and long reader names', async ({ page }) => {
  const profileCard = page
    .getByRole('heading', { name: 'Reader', exact: true })
    .locator('xpath=ancestor::div[contains(@class, "ant-card")][1]');
  await expect(profileCard).toBeVisible();
  const heightBefore = (await profileCard.boundingBox()).height;
  const calendarCard = page
    .getByRole('heading', { name: 'Reading momentum' })
    .locator('xpath=ancestor::div[contains(@class, "ant-card")][1]');
  const calendarHeightBefore = (await calendarCard.boundingBox()).height;
  await page.getByRole('button', { name: 'Detailed statistics' }).click();
  await expect
    .poll(async () => (await calendarCard.boundingBox()).height)
    .toBeGreaterThan(calendarHeightBefore + 50);
  expect((await profileCard.boundingBox()).height).toBe(heightBefore);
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

test('profile pins fit alongside the overflow and the owner can edit them by keyboard', async ({
  page,
}) => {
  const section = page.getByRole('region', { name: 'Achievements' });
  const first = section.getByRole('button', { name: catalogue[0].title.en });
  const overflow = section.getByRole('button', { name: 'More achievements (+1)' });
  await expect(overflow).toBeVisible();
  const artwork = section.locator('img');
  await expect(artwork).toHaveCount(4);
  await expect
    .poll(() =>
      artwork.evaluateAll((images) =>
        images.every((image) => image.complete && image.naturalWidth > 0),
      ),
    )
    .toBe(true);
  const firstBox = await first.boundingBox();
  const overflowBox = await overflow.boundingBox();
  const row = await section.boundingBox();
  expect(
    Math.abs(firstBox.y + firstBox.height / 2 - overflowBox.y - overflowBox.height / 2),
  ).toBeLessThan(2);
  expect(overflowBox.x + overflowBox.width).toBeLessThanOrEqual(row.x + row.width + 1);
  await first.focus();
  await page.keyboard.press('Enter');
  const detail = page.getByRole('dialog', { name: catalogue[0].title.en });
  await expect(detail.getByText(catalogue[0].description.en)).toBeVisible();
  await expect
    .poll(() => detail.evaluate((element) => element.contains(document.activeElement)))
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
  await expect(first).toBeFocused();
  await overflow.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(catalogue[4].description.en)).toBeVisible();
  await dialog.getByRole('button', { name: 'Choose featured badges' }).click();
  const unpin = dialog.getByRole('button', {
    name: `Remove from profile · ${catalogue[1].title.en}`,
  });
  await expect(unpin.getByText('×', { exact: true })).toBeVisible();
  await unpin.focus();
  await page.keyboard.press('Space');
  const expected = [catalogue[0].id, catalogue[2].id, catalogue[3].id];
  await page.route('**/api/achievements/featured', (route) =>
    route.fulfill({
      json: {
        earnedIds: catalogue.slice(0, 5).map((badge) => badge.id),
        featuredIds: route.request().postDataJSON().ids,
      },
    }),
  );
  const saved = page.waitForRequest(
    (request) => request.method() === 'PUT' && request.url().endsWith('/api/achievements/featured'),
  );
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  expect((await saved).postDataJSON()).toEqual({ ids: expected });
  await expect(section.getByRole('button', { name: 'More achievements (+2)' })).toBeVisible();
});
