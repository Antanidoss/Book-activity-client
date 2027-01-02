import { test, expect } from '@playwright/test';
import { mockReaderDna } from './dna.js';
import catalogue from '../../src/data/achievements.json' with { type: 'json' };

test.beforeEach(async ({ page }) => {
  await mockReaderDna(page);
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
          profileReviews: { items: [], totalCount: 0 },
          reading: { items: [], totalCount: 0 },
          finished: { items: [], totalCount: 0 },
          wanted: { items: [], totalCount: 0 },
          userById: {
            id: route.request().postDataJSON().variables?.userId ?? 'me',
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

test('follow lists do not duplicate shelves on a public profile', async ({ page }) => {
  await page.goto('/profile?userId=other');
  await page.getByRole('link', { name: 'Книги', exact: true }).click();
  const shelves = page.getByRole('region', { name: 'Статус чтения' });
  const dialog = page.getByRole('dialog');
  await expect(shelves).toBeVisible();
  for (const name of ['2 подписчика', '2 подписки']) {
    await page.getByRole('button', { name }).click();
    await dialog.getByRole('button', { name: 'Закрыть' }).click();
    await expect(dialog).toBeHidden();
    await expect(shelves).toHaveCount(1);
  }
});

test('follow buttons align for short and long reader names', async ({ page }) => {
  const profileCard = page
    .getByRole('heading', { name: 'Reader', exact: true })
    .locator('xpath=ancestor::div[contains(@class, "ant-card")][1]');
  await expect(profileCard).toBeVisible();
  const heightBefore = (await profileCard.boundingBox()).height;
  await page.getByRole('link', { name: 'Статистика', exact: true }).click();
  const calendarCard = page
    .getByRole('heading', { name: 'Активность чтения' })
    .locator('xpath=ancestor::div[contains(@class, "ant-card")][1]');
  const calendarHeightBefore = (await calendarCard.boundingBox()).height;
  await page.getByRole('button', { name: 'Подробная статистика' }).click();
  await expect
    .poll(async () => (await calendarCard.boundingBox()).height)
    .toBeGreaterThan(calendarHeightBefore + 50);
  expect((await profileCard.boundingBox()).height).toBe(heightBefore);
  await page.getByRole('button', { name: '2 подписки' }).click();
  const dialog = page.getByRole('dialog');
  const buttons = dialog.getByRole('button', { name: 'Отписаться' });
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

test('reloading a post after closing its editor keeps the post in reading mode', async ({
  page,
}) => {
  const post = {
    type: 'post',
    id: 'mine',
    userId: 'me',
    userName: 'Reader',
    title: 'Заметки о книге',
    content: 'Мне понравилась эта книга',
    createdAt: '2026-12-10T12:00:00Z',
  };
  await page.route('**/api/feed/posts/me?take=5&avatarUrls=true', (route) =>
    route.fulfill({ json: [post] }),
  );
  await page.route('**/api/feed/post/mine?avatarUrls=true', (route) =>
    route.fulfill({ json: post }),
  );
  await page.getByRole('link', { name: 'Публикации' }).click();
  await page.locator('#profile-posts').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Действия с постом' }).click();
  await page.getByRole('menuitem', { name: /Редактировать/ }).click();
  const editor = page.getByRole('dialog', { name: 'Редактировать пост' });
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: 'Закрыть' }).click();
  await expect(editor).toBeHidden();
  await page.reload();
  await expect(page.getByText(post.title, { exact: true }).first()).toBeVisible();
  await expect(editor).toBeHidden();
});

test('profile pins fit alongside the overflow and the owner can edit them by keyboard', async ({
  page,
}) => {
  const section = page.getByRole('region', { name: 'Достижения' });
  const first = section.getByRole('button', { name: catalogue[0].title });
  const overflow = section.getByRole('button', { name: 'Другие достижения (+1)' });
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
  const detail = page.getByRole('dialog', { name: catalogue[0].title });
  await expect(detail.getByText(catalogue[0].description)).toBeVisible();
  await expect
    .poll(() => detail.evaluate((element) => element.contains(document.activeElement)))
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
  await expect(first).toBeFocused();
  await overflow.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(catalogue[4].description)).toBeVisible();
  await dialog.getByRole('button', { name: 'Выбрать значки для профиля' }).click();
  const unpin = dialog.getByRole('button', {
    name: `Убрать из профиля · ${catalogue[1].title}`,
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
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  expect((await saved).postDataJSON()).toEqual({ ids: expected });
  await expect(section.getByRole('button', { name: 'Другие достижения (+2)' })).toBeVisible();
});

test('back restores the expanded profile and the post that was opened', async ({ page }) => {
  const posts = Array.from({ length: 9 }, (_, i) => ({
    type: 'post',
    id: 'p' + i,
    userId: 'me',
    userName: 'Reader',
    title: 'Запись ' + i,
    content: 'Строка текста. '.repeat(60),
    createdAt: '2026-12-10T12:00:00Z',
  }));
  await page.route('**/api/feed/posts/me?**', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const start = posts.findIndex((p) => p.id === params.get('afterId')) + 1;

    return route.fulfill({ json: posts.slice(start, start + Number(params.get('take'))) });
  });
  await page.route('**/api/feed/post/p5?avatarUrls=true', (route) =>
    route.fulfill({ json: posts[5] }),
  );
  await page.getByRole('link', { name: 'Публикации' }).click();
  const section = page.locator('#profile-posts');
  await section.scrollIntoViewIfNeeded();
  const more = section.getByRole('button', { name: 'Загрузить ещё' });
  await more.click();
  const slots = section.locator('[data-post-id], [aria-label="Показать публикацию"]');
  await expect(slots).toHaveCount(8);
  await more.scrollIntoViewIfNeeded();
  const link = section.getByRole('link', { name: 'Запись 5' });
  await section
    .locator('[data-post-id="p5"]')
    .getByRole('button', { name: 'Действия с постом' })
    .click();
  await page.getByRole('menuitem', { name: /Редактировать/ }).click();
  await expect(page.getByRole('dialog', { name: 'Редактировать пост' })).toBeVisible();
  await page.goBack();
  await expect(slots).toHaveCount(8);
  await expect(link).toBeInViewport();
  await link.click();
  await expect(page).toHaveURL(/post\/p5/);
  await expect(section).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Запись 5' })).toBeVisible();
  await page.goBack();
  await expect(link).toBeInViewport();
  await expect(slots).toHaveCount(8);
  await more.scrollIntoViewIfNeeded();
  await expect(section.getByRole('link', { name: 'Запись 7' })).toBeVisible();
});
