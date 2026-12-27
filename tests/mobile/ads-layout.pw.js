import { test, expect } from '@playwright/test';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const books = Array.from({ length: 47 }, (_, index) => ({
  id: `book-${index + 1}`,
  title: `Book ${index + 1}`,
  coverUrl: null,
  openLibraryCoverId: null,
  averageRating: null,
  bookOpinionsCount: 0,
  bookAuthors: [],
  isActiveBook: true,
  hasOpinion: false,
}));

test('one compact mobile banner follows all picks, including single-book rows', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 430, height: 932 });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          notifications: { items: [], totalCount: 0 },
          libraryPicks: [
            { kind: 'PERSONAL', items: [books[0]] },
            { kind: 'POPULAR', items: [books[1]] },
            { kind: 'RECENT', items: books.slice(2, 10) },
            { kind: 'DAILY', items: books.slice(10, 18) },
          ],
        },
      },
    }),
  );
  await page.route('**/ads/system/context.js', (route) => route.abort());
  await page.goto('/books');
  const slot = page.locator('[id^="yandex_rtb_"]');
  await expect(slot).toHaveCount(1);
  await expect(slot).toHaveCSS('max-height', '100px');
  const last = page.getByRole('region', { name: 'Подборка дня' });
  const before = await last.boundingBox();
  await slot.evaluate((node) => node.append(document.createTextNode('Реклама')));
  expect((await slot.boundingBox()).y).toBeGreaterThanOrEqual(before.y + before.height);
  expect(await last.boundingBox()).toEqual(before);
});

test('keeps five columns when the short last page no longer needs scrolling', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/ads/system/context.js', (route) => route.abort());
  const sizes = [];
  await page.route('**/graphql', (route) => {
    const { query, variables } = route.request().postDataJSON();
    const { skip, take } = variables;
    if (query.includes('books(')) sizes.push(take);
    const items = books.slice(0, 27).slice(skip, skip + take);

    return route.fulfill({ json: { data: { books: { items, totalCount: 27 } } } });
  });
  await page.goto('/books?view=all');
  await expect(page.locator('article')).toHaveCount(25);
  await page.locator('.ant-pagination-item-2').click();
  await expect(page.locator('article')).toHaveCount(2);
  await expect(page.locator('.ant-pagination-item-active')).toHaveText('2');
  expect(sizes).toEqual([25, 25]);
});

for (const path of ['/books', '/activeBooks']) {
  test(`paginates books and stacks ads independently on ${path}`, async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const pageSize = path === '/activeBooks' ? 40 : isMobile ? 30 : 45;
    const results = books.slice(0, pageSize + 2);
    if (!isMobile) await page.setViewportSize({ width: 2277, height: 954 });
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({
        json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } },
      }),
    );
    await page.route('**/graphql', (route) => {
      const { skip = 0, take = 40 } = route.request().postDataJSON().variables ?? {};
      const items = results.slice(skip, skip + take);

      return route.fulfill({
        json: {
          data: {
            books: { items, totalCount: results.length },
            activeBooks: {
              items: items.map((book) => ({
                id: `active-${book.id}`,
                readingFraction: 0.5,
                hasFile: false,
                book,
              })),
              totalCount: results.length,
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
        window.adRequests = [];
        window.Ya = { Context: { AdvManager: { render: ({ renderTo, blockId }, onNoFill) => {
          window.adRequests.push(blockId);
          const frame = document.createElement('iframe');
          frame.dataset.blockId = blockId;
          frame.style.cssText = 'display:block;width:100%;height:var(--test-ad-height,660px);border:0';
          const target = document.getElementById(renderTo);
          const maxHeight = getComputedStyle(target).maxHeight;
          if (maxHeight !== 'none') frame.style.maxHeight = maxHeight;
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
    await expect(cards).toHaveCount(pageSize, { timeout: 15000 });
    const blockNumbers = path === '/activeBooks' ? [2, 12] : [1, 5, 6, 7, 8, 9, 10, 11];
    if (isMobile) blockNumbers.length = 1;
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
    const pagination = page.locator('.ant-pagination');
    if (isMobile && path === '/books') {
      const last = await cards.nth(14).boundingBox();
      expect(banners[0].height).toBe(100);
      expect(banners[0].top).toBeGreaterThanOrEqual(last.y + last.height);
      expect((await cards.nth(15).boundingBox()).y).toBeGreaterThanOrEqual(banners[0].bottom);

      const phone = page.viewportSize();
      await shelf.evaluate((element) => {
        element.style.height = '1600px';
      });
      await page.setViewportSize({ width: 1024, height: 768 });
      await expect(frames).toHaveCount(2);
      await expect(frames.first()).toHaveCSS('height', '660px');
      expect(await page.evaluate(() => window.adRequests)).toEqual([
        'R-A-20647493-1',
        'R-A-20647493-1',
        'R-A-20647493-5',
      ]);
      await page.setViewportSize(phone);
      await expect(frames).toHaveCount(1);
      await expect(frames.first()).toHaveCSS('height', '100px');
      await shelf.evaluate((element) => {
        element.style.height = '';
      });
    } else if (isMobile) {
      const last = await cards.last().boundingBox();
      const pager = await pagination.boundingBox();
      expect(pager.y).toBeGreaterThanOrEqual(last.y + last.height);
      expect(banners[0].height).toBe(100);
      expect(banners[0].top).toBeGreaterThanOrEqual(pager.y + pager.height);
      const phone = page.viewportSize();
      await page.setViewportSize({ width: 1024, height: 768 });
      await expect(frames).toHaveCount(2);
      await expect(frames.first()).toHaveCSS('height', '660px');
      await page.setViewportSize(phone);
      await expect(frames).toHaveCount(1);
      await expect(frames.first()).toHaveCSS('height', '100px');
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

    if (!isMobile || path === '/books') {
      const lastSlot = await slots.last().boundingBox();
      expect((await pagination.boundingBox()).y).toBeGreaterThanOrEqual(
        lastSlot.y + lastSlot.height,
      );
    }

    await pagination.getByTitle('2', { exact: true }).click();
    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toContainText(`Book ${pageSize + 1}`);
    if (!isMobile && path === '/books') {
      await page.setViewportSize({ width: 1800, height: 954 });
      await expect(cards.first()).toContainText('Book 41');
      await expect(cards).toHaveCount(7);
      await page.setViewportSize({ width: 1280, height: 954 });
      await expect(pagination.locator('.ant-pagination-item-active')).toHaveText('3');
      await expect(cards.first()).toContainText('Book 41');
      await page.setViewportSize({ width: 2277, height: 954 });
      await expect(cards.first()).toContainText('Book 46');
      await expect(cards).toHaveCount(2);
    }

    if (isMobile) {
      await expect(slots).toHaveCount(0);

      return;
    }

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

for (const path of ['/books?view=all', '/activeBooks'])
  test('changing pages reveals the first new result on ' + path, async ({ page }) => {
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({
        json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } },
      }),
    );
    await page.route('**/ads/system/context.js', (route) => route.abort());
    await page.route('**/graphql', (route) => {
      const { skip = 0, take = 40 } = route.request().postDataJSON().variables ?? {};
      const items = books
        .slice(0, take)
        .map((book, i) => ({ ...book, id: String(skip + i), title: 'Result ' + (skip + i) }));

      return route.fulfill({
        json: {
          data: {
            books: { items, totalCount: take * 2 },
            activeBooks: {
              items: items.map((book) => ({
                id: 'active-' + book.id,
                readingFraction: 0.5,
                hasFile: false,
                book,
              })),
              totalCount: take * 2,
            },
            notifications: { items: [], totalCount: 0 },
          },
        },
      });
    });
    await page.goto(path);
    const first = page.locator(path === '/activeBooks' ? '.ant-card' : 'article').first();
    await expect(first).toContainText('Result 0');
    await page.locator('.ant-pagination-item-2').click();
    await expect(first).not.toContainText('Result 0');
    await expect(first).toBeInViewport();
  });
