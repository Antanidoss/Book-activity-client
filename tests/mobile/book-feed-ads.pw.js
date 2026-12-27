import { test, expect } from '@playwright/test';

const book = {
  id: 'book-1',
  title: 'Test book',
  description: 'A book description',
  isDescriptionMachineTranslated: false,
  isbn: null,
  isWanted: false,
  isActiveBook: true,
  coverUrl: null,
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

test('returning from a book restores the viewed feed and the original card', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/api/feed/memory', (route) => route.fulfill({ status: 204 }));
  const history = Array.from({ length: 40 }, (_, index) => ({
    ...posts[0],
    type: index === 22 ? 'review' : 'quote',
    id: 'item-' + index,
    content: index === 22 ? 'Long review\n'.repeat(80) : 'A quote',
    likesCount: 0,
    hasLike: false,
    bookId: book.id,
    bookTitle: 'Book ' + index,
  }));
  await page.route('**/api/feed/list?avatarUrls=true', (route) => {
    const { seen, exclude } = route.request().postDataJSON();
    const start = exclude.length
      ? history.findIndex((item) => item.id === exclude.at(-1).id) + 1
      : 0;
    const items = history.slice(start, start + 20);

    return route.fulfill({ json: { items: seen ? items : [], before: '2026-01-01T00:00:00Z' } });
  });
  await page.goto('/feed');
  await page.getByRole('button', { name: 'Посмотреть просмотренное' }).click();
  await expect(page.getByRole('link', { name: 'Book 0', exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const link = page.getByRole('link', { name: 'Book 22', exact: true });
  await link.click();
  await expect(page.getByRole('heading', { name: book.title })).toBeVisible();
  // The long review moved just beyond the two previously loaded pages.
  const [opened] = history.splice(22, 1);
  const extra = Array.from({ length: 10 }, (_, i) => ({
    ...history[0],
    id: 'extra-' + i,
    bookTitle: 'Extra ' + i,
  }));
  history.push(extra[0], opened, ...extra.slice(1));
  await page.goBack();
  await expect(link).toBeInViewport();
  await page.goForward();
  await expect(page.getByRole('heading', { name: book.title })).toBeVisible();
  await page.goBack();
  await expect(link).toBeInViewport();
  await page.getByRole('button', { name: 'Новые публикации' }).click();
  await expect(page.getByRole('button', { name: 'Посмотреть просмотренное' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Посмотреть просмотренное' })).toBeVisible();
});

test('a guest returns from sign-in to the requested book section', async ({ page }) => {
  await page.goto('/book?bookId=book-1');
  for (const [label, hash] of [
    ['Отзывы', 'reviews'],
    ['Цитаты', 'quotes'],
  ]) {
    await page.getByRole('link', { name: label, exact: true }).click();
    await expect(page.locator('#' + hash)).toBeInViewport();
    if (hash === 'reviews') {
      await page.locator('#reviews').getByRole('button', { name: 'Добавить отзыв' }).click();
    } else {
      await page.getByRole('button', { name: 'Добавить в «Буду читать»' }).click();
    }

    await expect(page.getByRole('button', { name: 'Войти', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp('#' + hash + '$'));
    await expect(page.locator('#' + hash)).toBeInViewport();
  }
});

test('a late page of reviews does not hide the requested quotes', async ({ page }) => {
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/graphql', async (route) => {
    if (!route.request().postDataJSON().query.includes('bookOpinions(')) return route.fallback();
    await pending;
    const items = Array.from({ length: 8 }, (_, i) => ({
      id: 'review-' + i,
      bookId: book.id,
      grade: 4,
      description: 'Review text '.repeat(60),
      user: { id: 'reader-' + i, userName: 'Reader ' + i },
      likesCount: 0,
      dislikesCount: 0,
    }));

    return route.fulfill({ json: { data: { bookOpinions: { totalCount: items.length, items } } } });
  });
  await page.goto('/book?bookId=book-1#quotes');
  await expect(page.locator('#quotes')).toBeInViewport();
  release();
  await expect(page.getByText('Reader 7')).toBeVisible();
  await expect(page.locator('#quotes')).toBeInViewport();
});

test('a missing post shows one message and a way back to the feed', async ({ page }) => {
  await page.route('**/api/feed/post/missing?avatarUrls=true', (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
  await page.goto('/post/missing');
  await expect(page.getByText('Пост недоступен')).toBeVisible();
  await expect(page.locator('.ant-message-error')).toHaveCount(0, { timeout: 1000 });
  await page.getByRole('link', { name: 'Перейти в ленту' }).click();
  await expect(page).toHaveURL(/\/feed$/);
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
