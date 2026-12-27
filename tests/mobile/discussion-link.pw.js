import { expect, test } from '@playwright/test';

for (const suffix of ['', '/']) {
  test(`post links with a comment open the discussion (trailing slash: ${!!suffix})`, async ({
    page,
  }) => {
    const postId = 'cd5b8f34-660f-4a82-9e69-11681ab1ccfd';
    const commentId = '73743629-79bd-4b72-b790-9c9bdd4aa214';
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({ json: { success: true, result: null } }),
    );
    await page.route('**/api/feed/post/' + postId + '?avatarUrls=true', (route) =>
      route.fulfill({
        json: {
          type: 'post',
          id: postId,
          userId: 'author',
          userName: 'Author',
          title: 'Night train',
          content: 'Trip notes',
          createdAt: '2026-01-01T00:00:00Z',
        },
      }),
    );
    await page.route(`**/api/feed/posts/${postId}/comments?**`, (route) =>
      route.fulfill({
        json: {
          items: [
            { id: commentId, userId: 'reader', userName: 'Reader', text: 'I took the same train.' },
          ],
          totalCount: 1,
        },
      }),
    );
    await page.goto(`/post/${postId}${suffix}?comment=${commentId}`);
    await expect(page.getByRole('heading', { name: 'Night train' })).toBeVisible();
    await expect(page.getByText('I took the same train.', { exact: true })).toBeVisible();
  });
}
