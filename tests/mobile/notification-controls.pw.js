import { expect, test } from '@playwright/test';

test('opening a post from a notification dismisses the notification panel', async ({
  page,
  isMobile,
}) => {
  const postId = '11111111-1111-1111-1111-111111111111';
  await page.route('**/api/feed/post/' + postId + '?avatarUrls=true', (route) =>
    route.fulfill({
      json: {
        type: 'post',
        id: postId,
        userId: 'me',
        userName: 'Reader',
        title: 'Пост читателя',
        content: 'Текст поста',
        createdAt: '2026-01-01T00:00:00Z',
      },
    }),
  );
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          activeBooks: { items: [], totalCount: 0 },
          notifications: {
            totalCount: 1,
            items: [
              {
                id: 'n1',
                description: 'social:' + JSON.stringify({ kind: 'postLike', name: 'Анна', postId }),
                fromUser: { id: 'reader', avatarUrl: null },
              },
            ],
          },
        },
      },
    }),
  );
  await page.goto('/activeBooks');
  const updates = page.getByRole('button', { name: 'Уведомления' });
  if (isMobile) await updates.tap();
  else await updates.click();
  const notification = page.getByRole('link', { name: /Анна.*ваш пост/ });
  await notification.click();
  await expect(page.getByRole('heading', { name: 'Пост читателя' })).toBeVisible();
  await expect(notification).toBeHidden();
});
