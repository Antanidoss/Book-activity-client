import { test, expect } from '@playwright/test';

const books = Array.from({ length: 42 }, (_, index) => ({
  id: `book-${index + 1}`,
  title: `Book ${index + 1}`,
  imageDataBase64: null,
  openLibraryCoverId: null,
  averageRating: null,
  bookOpinionsCount: 0,
  bookAuthors: [],
  isActiveBook: true,
  hasOpinion: false,
}));

for (const path of ['/books', '/activeBooks']) {
  test(`paginates 40 books and stacks ads independently on ${path}`, async ({ page }, testInfo) => {
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({
        json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } },
      }),
    );
    await page.route('**/graphql', (route) => {
      const { skip = 0, take = 40 } = route.request().postDataJSON().variables ?? {};
      const items = books.slice(skip, skip + take);

      return route.fulfill({
        json: {
          data: {
            books: { items, totalCount: books.length },
            activeBooks: {
              items: items.map((book) => ({ id: `active-${book.id}`, readingFraction: 0.5, book })),
              totalCount: books.length,
            },
            notifications: { items: [], totalCount: 0 },
            categories: { items: [], totalCount: 0 },
            authors: { items: [], totalCount: 0 },
          },
        },
      });
    });
    await page.route('**/api/reader/**', (route) => route.fulfill({ status: 404 }));
    await page.route('**/ads/system/context.js', (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: `
        window.Ya = { Context: { AdvManager: { render: ({ renderTo, blockId }, onNoFill) => {
          const frame = document.createElement('iframe');
          frame.dataset.blockId = blockId;
          frame.style.cssText = 'display:block;width:100%;height:var(--test-ad-height,660px);border:0';
          const target = document.getElementById(renderTo);
          target.appendChild(frame);
          target.addEventListener('test-no-fill', () => {
            frame.remove();
            onNoFill();
          }, { once: true });
        } } } };
      `,
      }),
    );
    await page.goto(path === '/books' ? '/books?view=all' : path);
    const cards = page.locator(path === '/books' ? 'article' : '.ant-card');
    const slots = page.locator('[id^="yandex_rtb_"]');
    await expect(cards).toHaveCount(40, { timeout: 15000 });
    const isMobile = testInfo.project.name === 'mobile';
    const blockNumbers =
      path === '/activeBooks' ? [2, 12] : isMobile ? [1, 5, 6, 7] : [1, 5, 6, 7, 8, 9, 10, 11];
    const shelf = cards.first().locator('..');
    if (!isMobile) {
      await shelf.evaluate((element) => {
        element.style.height = '5600px';
      });
    }

    await expect(slots).toHaveCount(blockNumbers.length);
    if (path === '/activeBooks')
      await expect(cards.first().locator('input[type=file]')).toHaveCount(1);
    const before = await cards.first().boundingBox();
    await page.waitForFunction(
      (count) => window.Ya && window.yaContextCb?.length >= count,
      blockNumbers.length,
    );
    await page.evaluate(() => {
      window.yaContextCb.forEach((callback) => callback());
      window.yaContextCb.push = (callback) => queueMicrotask(callback);
    });
    const frames = slots.locator('iframe');
    await expect(frames).toHaveCount(blockNumbers.length);
    expect(await frames.evaluateAll((nodes) => nodes.map((n) => n.dataset.blockId))).toEqual(
      blockNumbers.map((n) => `R-A-20647493-${n}`),
    );
    const after = await cards.first().boundingBox();
    expect(after.width).toBe(before.width);
    expect(after.height).toBe(before.height);
    const banners = await frames.evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect().toJSON()),
    );
    if (isMobile) {
      const firstRow = path === '/books' ? 3 : 2;
      const last = await cards.nth(firstRow - 1).boundingBox();
      expect(banners[0].top).toBeGreaterThanOrEqual(last.y + last.height);
      expect(banners[1].top).toBe(banners[0].bottom + 24);
      expect((await cards.nth(firstRow).boundingBox()).y).toBeGreaterThanOrEqual(banners[1].bottom);
      for (let slot = 2; slot < banners.length; slot++) {
        const count = slot === 2 ? 21 : 30;
        const previous = await cards.nth(count - 1).boundingBox();
        expect(banners[slot].top).toBeGreaterThanOrEqual(previous.y + previous.height);
        expect((await cards.nth(count).boundingBox()).y).toBeGreaterThanOrEqual(
          banners[slot].bottom,
        );
      }
    } else {
      for (let i = 1; i < banners.length; i++) {
        expect(banners[i].x).toBe(banners[0].x);
        expect(banners[i].top).toBe(banners[i - 1].bottom + 24);
      }

      for (const width of [1024, 2277]) {
        await page.setViewportSize({ width, height: 954 });
        const shelfBox = await shelf.boundingBox();
        const banner = await slots.first().boundingBox();
        expect(banner.x).toBeGreaterThanOrEqual(shelfBox.x + shelfBox.width + 24);
        expect(banner.x + banner.width).toBeLessThanOrEqual(width);
        if (width === 2277) expect(shelfBox.width).toBe(1440);
      }

      await shelf.evaluate((element) => {
        element.style.height = '1600px';
      });
      await expect(slots).toHaveCount(2);
      await page.evaluate(() =>
        document.documentElement.style.setProperty('--test-ad-height', '200px'),
      );
      if (path === '/books') await expect.poll(() => frames.count()).toBeGreaterThan(2);
      else await expect(frames).toHaveCount(2);
      await shelf.evaluate((element) => {
        element.style.height = '';
      });
      await cards.last().scrollIntoViewIfNeeded();
      const lastAd = await frames.last().boundingBox();
      expect(lastAd.y + lastAd.height).toBeGreaterThan(80);
      expect(lastAd.y + lastAd.height).toBeLessThanOrEqual(page.viewportSize().height);
      const booksBox = await shelf.boundingBox();
      expect(lastAd.y + lastAd.height).toBeLessThanOrEqual(booksBox.y + booksBox.height + 1);
      await page.evaluate(() => document.documentElement.style.removeProperty('--test-ad-height'));
      await expect
        .poll(() =>
          frames.evaluateAll((nodes) => {
            const last = nodes.at(-1)?.getBoundingClientRect();

            return last?.height === 660 && last.bottom > 80 && last.bottom <= window.innerHeight;
          }),
        )
        .toBe(true);
    }

    const pagination = page.locator('.ant-pagination');
    expect((await pagination.boundingBox()).y).toBeGreaterThanOrEqual(
      (await slots.last().boundingBox()).y + 660,
    );
    await pagination.getByTitle('2', { exact: true }).click();
    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toContainText('Book 41');
    await expect(slots).toHaveCount(1);
    const shortPageCard = await cards.first().boundingBox();
    await frames.first().evaluate((frame) => {
      frame.style.height = '1800px';
    });
    expect((await cards.first().boundingBox()).height).toBe(shortPageCard.height);
    if (testInfo.project.name === 'desktop') {
      await slots.first().evaluate((slot) => slot.dispatchEvent(new Event('test-no-fill')));
      await expect(slots.nth(1).locator('iframe')).toHaveCount(1);
      await expect(slots.first().locator('iframe')).toHaveCount(0);
    }
  });
}
