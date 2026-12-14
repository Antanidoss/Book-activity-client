import { test, expect } from '@playwright/test';

const books = [1, 2, 3, 4, 5].map((id) => ({
  id: `book-${id}`,
  title: `Book ${id}`,
  imageDataBase64: null,
  openLibraryCoverId: null,
  averageRating: null,
  bookOpinionsCount: 0,
  bookAuthors: [],
  isActiveBook: true,
  hasOpinion: false,
}));

for (const [path, blockId] of [
  ['/books', 'R-A-20647493-1'],
  ['/activeBooks', 'R-A-20647493-2'],
]) {
  test(`places the ad beside or between books on ${path}`, async ({ page }, testInfo) => {
    await page.addInitScript(() => localStorage.setItem('language', 'en'));
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({
        json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } },
      }),
    );
    await page.route('**/graphql', (route) =>
      route.fulfill({
        json: {
          data: {
            books: { items: books, totalCount: 100 },
            activeBooks: {
              items: books.map((book) => ({ id: `active-${book.id}`, readingFraction: 0.5, book })),
              totalCount: books.length,
            },
            notifications: { items: [], totalCount: 0 },
            categories: { items: [], totalCount: 0 },
            authors: { items: [], totalCount: 0 },
          },
        },
      }),
    );
    await page.route('**/ads/system/context.js', (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: `
      window.Ya = { Context: { AdvManager: { render: ({ renderTo, blockId }) => {
        const target = document.getElementById(renderTo);
        target.style.height = blockId.endsWith('-1') && innerWidth >= 992 ? '660px' : '120px';
        const frame = document.createElement('iframe');
        frame.dataset.blockId = blockId;
        frame.style.cssText = 'display:block;width:100%;height:100%;border:0';
        target.appendChild(frame);
      } } } };
      window.yaContextCb.forEach(callback => callback());
      window.yaContextCb.push = callback => callback();
    `,
      }),
    );
    await page.route('**/api/reader/**', (route) => route.fulfill({ status: 404 }));
    await page.goto(path);
    await expect(page.getByText('Book 3', { exact: true }).first()).toBeVisible();
    const card = (title) =>
      page
        .getByRole('link', { name: title, exact: true })
        .last()
        .locator(
          path === '/books'
            ? 'xpath=ancestor::article'
            : 'xpath=ancestor::div[contains(@class,"ant-col")][1]',
        );
    const first = card('Book 1');
    const second = card('Book 2');
    const third = card('Book 3');
    const ad = page.locator(`[id="yandex_rtb_${blockId}"]`);
    await expect(ad.locator('iframe')).toHaveCount(1);
    if (path === '/books') {
      const bottom = page.locator('#yandex_rtb_R-A-20647493-4-catalog-bottom');
      await expect(ad.locator('iframe')).toHaveAttribute('data-block-id', blockId);
      await expect(bottom.locator('iframe')).toHaveAttribute('data-block-id', 'R-A-20647493-4');
      const pagination = await page.locator('.ant-pagination').boundingBox();
      const firstBanner = await ad.boundingBox();
      const bottomBanner = await bottom.boundingBox();
      expect(bottomBanner.x).toBe(firstBanner.x);
      expect(bottomBanner.width).toBe(firstBanner.width);
      expect(bottomBanner.y).toBe(firstBanner.y + firstBanner.height + 24);
      expect(pagination.y).toBeGreaterThanOrEqual(bottomBanner.y + bottomBanner.height);
      if (testInfo.project.name === 'mobile') {
        expect((await third.boundingBox()).y).toBeGreaterThanOrEqual(
          bottomBanner.y + bottomBanner.height,
        );
      }
    }

    const [a, b, c, banner] = await Promise.all([
      first.boundingBox(),
      second.boundingBox(),
      third.boundingBox(),
      ad.boundingBox(),
    ]);
    if (testInfo.project.name === 'mobile') {
      expect(banner.y).toBeGreaterThanOrEqual(b.y + b.height);
      expect(banner.y + banner.height).toBeLessThanOrEqual(c.y);
      expect(banner.x + banner.width).toBeLessThanOrEqual(page.viewportSize().width);
    } else {
      expect(banner.x).toBeGreaterThanOrEqual(
        Math.max(a.x + a.width, b.x + b.width, c.x + c.width) - 1,
      );
      expect(banner.y).toBeLessThanOrEqual(a.y + a.height);
      expect(banner.x + banner.width).toBeLessThanOrEqual(page.viewportSize().width);
      await page.setViewportSize({ width: 1024, height: 800 });
      const [firstCard, secondCard, thirdCard, resizedAd] = await Promise.all([
        first.boundingBox(),
        second.boundingBox(),
        third.boundingBox(),
        ad.boundingBox(),
      ]);
      expect(resizedAd.x).toBeGreaterThanOrEqual(
        Math.max(
          firstCard.x + firstCard.width,
          secondCard.x + secondCard.width,
          thirdCard.x + thirdCard.width,
        ) - 1,
      );
      await expect(ad.locator('iframe')).toHaveCount(1);
      if (path === '/books') {
        await page.setViewportSize({ width: 2277, height: 954 });
        const [firstBook, fifthBook, toolbar, sideBanner, lowerBanner, pagination] =
          await Promise.all([
            first.boundingBox(),
            card('Book 5').boundingBox(),
            page
              .getByRole('combobox')
              .last()
              .locator('xpath=ancestor::div[contains(@class,"toolbar")]')
              .boundingBox(),
            ad.boundingBox(),
            page.locator('#yandex_rtb_R-A-20647493-4-catalog-bottom').boundingBox(),
            page.locator('.ant-pagination').boundingBox(),
          ]);
        expect(fifthBook.y).toBe(firstBook.y);
        expect(sideBanner.x).toBeGreaterThanOrEqual(toolbar.x + toolbar.width);
        expect(sideBanner.x + sideBanner.width).toBeLessThanOrEqual(page.viewportSize().width);
        expect(lowerBanner.x).toBe(sideBanner.x);
        expect(lowerBanner.y).toBe(sideBanner.y + sideBanner.height + 24);
        expect(pagination.y).toBeGreaterThanOrEqual(lowerBanner.y + lowerBanner.height);
      }
    }
  });
}
