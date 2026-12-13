import { test, expect } from '@playwright/test';

const book = {
  id: 'book-1',
  title: 'Test book',
  description: 'A book description',
  isDescriptionMachineTranslated: false,
  isbn: null,
  isWanted: false,
  isActiveBook: true,
  imageDataBase64: null,
  openLibraryCoverId: null,
  hasOpinion: false,
  averageRating: 0,
  bookOpinionsCount: 0,
  bookAuthors: [],
  bookCategories: [],
};
const posts = Array.from({ length: 6 }, (_, index) => ({
  type: 'post',
  id: `post-${index + 1}`,
  userId: 'author',
  userName: 'Author',
  title: `Post ${index + 1}`,
  content: '[{"text":"Post body"}]',
  createdAt: '2026-01-01T00:00:00Z',
  following: false,
}));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('language', 'en'));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/api/feed/guest**', (route) => route.fulfill({ json: posts }));
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          bookById: [book],
          bookOpinions: { items: [], totalCount: 0 },
          quotes: { items: [], totalCount: 0 },
          notifications: { items: [], totalCount: 0 },
        },
      },
    }),
  );
  await page.route('**/ads/system/context.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
    window.Ya = { Context: { AdvManager: { render: ({ renderTo }) => {
      const target = document.getElementById(renderTo);
      target.style.height = '120px';
      target.appendChild(document.createElement('iframe'));
    } } } };
    window.yaContextCb.forEach(callback => callback());
    window.yaContextCb.push = callback => callback();
  `,
    }),
  );
});

test('places the book ad beside the content on desktop and below the book on mobile', async ({
  page,
}, testInfo) => {
  await page.goto('/book?bookId=book-1');
  const title = page.getByRole('heading', { name: 'Test book' });
  await expect(title).toBeVisible();
  const card = title.locator('xpath=ancestor::div[contains(@class,"ant-card")][1]');
  const ad = page.locator('#yandex_rtb_R-A-20647493-3');
  await expect(ad.locator('iframe')).toHaveCount(1);
  const [bookBox, adBox] = await Promise.all([card.boundingBox(), ad.boundingBox()]);
  if (testInfo.project.name === 'mobile') {
    expect(adBox.y).toBeGreaterThanOrEqual(bookBox.y + bookBox.height);
  } else {
    expect(adBox.x).toBeGreaterThanOrEqual(bookBox.x + bookBox.width);
    expect(adBox.y).toBeLessThan(bookBox.y + bookBox.height);
  }

  expect(adBox.x + adBox.width).toBeLessThanOrEqual(page.viewportSize().width);
});

test('places distinct feed ads after the third and sixth post', async ({ page }) => {
  await page.goto('/feed');
  const third = page.getByRole('heading', { name: 'Post 3' });
  const fourth = page.getByRole('heading', { name: 'Post 4' });
  const ad = page.locator('#yandex_rtb_R-A-20647493-4-post-3');
  await expect(ad.locator('iframe')).toHaveCount(1);
  await expect(page.locator('#yandex_rtb_R-A-20647493-4-post-6 iframe')).toHaveCount(1);
  const [thirdBox, adBox, fourthBox] = await Promise.all([
    third.boundingBox(),
    ad.boundingBox(),
    fourth.boundingBox(),
  ]);
  expect(adBox.y).toBeGreaterThan(thirdBox.y + thirdBox.height);
  expect(adBox.y + adBox.height).toBeLessThan(fourthBox.y);
  expect(adBox.x + adBox.width).toBeLessThanOrEqual(page.viewportSize().width);
});
