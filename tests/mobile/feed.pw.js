import { test, expect } from '@playwright/test';

const pixel =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

test('feed opens the post editor and displays book covers and quotes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('language', 'en'));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          notifications: { items: [], totalCount: 0 },
          books: {
            items: [
              { id: 'b1', title: 'First book' },
              { id: 'b2', title: 'Second book' },
            ],
            totalCount: 2,
          },
        },
      },
    }),
  );
  await page.route('**/api/feed/list', (route) =>
    route.fulfill({
      json: {
        before: '2026-01-02T00:00:00Z',
        items: [
          {
            type: 'post',
            id: 'post',
            userId: 'other',
            userName: 'Jane',
            avatarDataBase64: pixel,
            title: 'A post',
            preview: 'A short introduction',
            coverIndex: 1,
            imageCount: 2,
            content: 'A short introduction',
            viewCount: 12,
            createdAt: '2026-01-01T00:00:00Z',
            following: true,
            books: [
              { id: 'b1', title: 'First book', imageDataBase64: pixel },
              { id: 'b2', title: 'Second book', imageDataBase64: pixel },
            ],
          },
          {
            type: 'quote',
            id: 'quote',
            userId: 'other',
            userName: 'Jane',
            content: 'A quote',
            viewCount: 0,
            createdAt: '2026-01-01T00:00:00Z',
            following: true,
          },
        ],
      },
    }),
  );
  await page.route('**/api/feed/posts/post/images/1', (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from(pixel, 'base64') }),
  );
  await page.route('**/api/feed/views', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/feed/posts', (route) => route.fulfill({ status: 204 }));
  await page.goto('/feed');
  await expect(page.getByRole('heading', { name: 'A post' })).toBeVisible();
  await expect(page.getByText('A short introduction')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Read more' })).toHaveAttribute('href', '/post/post');
  const cover = page.locator('article .post-cover');
  await expect(cover).toHaveCSS('object-fit', 'cover');
  const frame = await cover.boundingBox();
  expect(frame.width / frame.height).toBeCloseTo(16 / 9, 2);
  const viewCounts = page.locator('.feed-view-count');
  await expect(viewCounts).toHaveText(['12', '0']);
  await expect(viewCounts.first().getByRole('img', { name: 'Views' })).toBeVisible();
  const comments = await page.getByRole('button', { name: 'Comments', exact: true }).boundingBox();
  const count = await viewCounts.first().boundingBox();
  expect(count.x).toBeGreaterThan(comments.x + comments.width);
  expect(count.y + count.height / 2).toBeCloseTo(comments.y + comments.height / 2, 0);
  await expect(page.getByRole('link', { name: 'First book' })).toHaveAttribute(
    'href',
    '/book?bookId=b1',
  );
  await expect(page.getByRole('img', { name: 'First book' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Second book' })).toBeVisible();
  await expect(page.getByText('A quote')).toHaveCSS('font-family', /Georgia/);
  await page.getByRole('button', { name: 'Create post' }).click();
  await expect(page.getByRole('dialog', { name: 'New post' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Post text' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Post title' })).toHaveCSS('font-size', '36px');
  await expect(page.getByRole('textbox', { name: 'Post text' })).toHaveCSS('font-size', '18px');
  await page.getByRole('textbox', { name: 'Post text' }).fill('Reading together');
  await page.getByRole('textbox', { name: 'Post title' }).fill('Reading notes');
  await page.getByRole('textbox', { name: 'Feed excerpt' }).fill('Two books worth sharing');
  const upload = page.locator('input[type=file]');
  await upload.setInputFiles({
    name: 'too-large.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await expect(page.getByRole('alert')).toContainText('5 MB');
  await upload.setInputFiles(
    ['first.png', 'second.png'].map((name) => ({
      name,
      mimeType: 'image/png',
      buffer: Buffer.from(pixel, 'base64'),
    })),
  );
  await page.getByRole('radio', { name: 'second.png' }).check();
  const books = page.getByRole('combobox', { name: 'Mention books' });
  await books.click();
  await page.locator('.ant-select-item-option').getByText('First book', { exact: true }).click();
  await books.click();
  await page.locator('.ant-select-item-option').getByText('Second book', { exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Post text' })).toHaveText('Reading together');
  const request = page.waitForRequest(
    (req) => req.url().endsWith('/api/feed/posts') && req.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const sent = await request;
  const form = await new Response(sent.postDataBuffer(), {
    headers: { 'content-type': sent.headers()['content-type'] },
  }).formData();
  expect(form.getAll('bookIds')).toEqual(['b1', 'b2']);
  expect(form.get('coverIndex')).toBe('1');
  expect(form.getAll('images').map((file) => file.name)).toEqual(['first.png', 'second.png']);
  await expect(page.getByRole('dialog', { name: 'New post' })).toBeHidden();
});
