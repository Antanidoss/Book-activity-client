import { expect, test } from '@playwright/test';
import { pdf } from './reader/helpers.js';

async function openShelf(page, count = 1, path = '/activeBooks') {
  const shelf = { hasFile: false, positions: 0, pages: 0, calls: await mockPanels(page) };
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/api/reader/*/position', (route) => {
    shelf.positions++;

    return route.fulfill({
      json: { version: 'v1', fileName: 'travel.pdf', position: 'page:7', positionVersion: 'p1' },
    });
  });
  await page.route('**/graphql', (route) => {
    const { query } = route.request().postDataJSON();
    if (!query.includes('libraryPage(')) {
      return route.fulfill({ json: { data: { notifications: { items: [], totalCount: 0 } } } });
    }

    expect(query).toContain('hasFile');
    shelf.pages++;
    const { hasFile } = shelf;
    const data = {
      activeBooks: {
        totalCount: count,
        items: Array.from({ length: count }, (_, index) => ({
          id: 'active-' + (index + 1),
          hasFile,
          readingFraction: hasFile ? 0.7 : 0.4,
          book: {
            id: 'b' + (index + 1),
            title: 'Travels ' + (index + 1),
            hasOpinion: false,
            coverUrl: count === 1 ? null : '/cover/' + (index + 1),
            openLibraryCoverId: null,
            averageRating: 0,
          },
        })),
      },
    };

    return route.fulfill({ json: { data } });
  });
  await page.goto(path);
  await expect(page.getByRole('button', { name: 'Добавить файл книги' }).first()).toBeVisible();
  await expect(page.getByText('40%', { exact: true }).first()).toBeVisible();
  expect(shelf.positions).toBe(0);
  await expect(page.getByRole('heading', { name: 'Мои цели' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Создать полку' })).toBeVisible();
  expect(shelf.pages).toBe(1);

  return shelf;
}

test('offscreen books reserve cover space without fetching images until focus', async ({
  page,
}) => {
  await page.route('**/cover/*', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>',
    }),
  );
  await openShelf(page, 40);
  const first = page.getByRole('img', { name: 'Travels 1', exact: true });
  await expect(first).toHaveAttribute('aria-busy', 'false');
  const last = page.getByRole('link', { name: 'Travels 40' }).first();
  await expect(last.locator('img')).toHaveCount(0);
  const upload = page.locator('#book-file-active-40');
  await expect(upload).toHaveCount(0);
  const before = await last.boundingBox();
  expect(before.height).toBeGreaterThan(30);
  await last.focus();
  await expect(upload).toHaveCount(1);
  await expect(last.locator('img')).toHaveAttribute('aria-busy', 'false');
  expect((await last.boundingBox()).height).toBeCloseTo(before.height, 0);
});

async function upload(page, shelf) {
  await page.route('**/api/reader/active-1/file?*', (route) => {
    shelf.hasFile = true;

    return route.fulfill({ status: 204 });
  });
  await page.locator('#book-file-active-1').setInputFiles({
    name: 'travel.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('pdf'),
  });
  await expect(page.getByText('70%', { exact: true })).toBeVisible();
}

async function mockPanels(page) {
  const calls = { diary: 0, timer: 0, shelves: 0 };
  await page.route('**/api/diary/time-zone', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/diary?*', (route) => {
    calls.diary++;

    return route.fulfill({
      json: {
        goals: { minutes: null, days: null, books: null, timeZone: 'UTC' },
        today: '2026-12-27',
        entries: [],
        streak: 0,
        record: 0,
      },
    });
  });
  await page.route('**/api/reader/timer', (route) => {
    calls.timer++;

    return route.fulfill({ status: 204 });
  });
  await page.route('**/shelves/layout', (route) => {
    calls.shelves++;

    return route.fulfill({ json: { shelves: [], order: ['Reading', 'Finished', 'Want to read'] } });
  });

  return calls;
}

test('fresh focus skips all requests and upload refreshes book and diary only', async ({
  page,
}) => {
  const shelf = await openShelf(page);
  const { calls } = shelf;
  const initial = { ...calls };
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await upload(page, shelf);
  expect(shelf.pages).toBe(2);
  await expect.poll(() => calls).toEqual({ ...initial, diary: initial.diary + 1 });
});

test('the shelf refreshes on focus and only the reader requests the position', async ({ page }) => {
  const shelf = await openShelf(page);
  shelf.hasFile = true;
  await page.clock.setFixedTime(new Date(Date.now() + 30_000));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('70%', { exact: true })).toBeVisible();
  expect(shelf.pages).toBe(2);
  const read = page.getByRole('link', { name: 'Читать', exact: true });
  await expect(read).toHaveAttribute('href', '/reader/active-1');
  expect(shelf.positions).toBe(0);
  await read.click();
  await expect(page).toHaveURL('/reader/active-1');
  await expect.poll(() => shelf.positions).toBeGreaterThan(0);
  await page.goBack();
  await expect(read).toBeVisible();
});

test('Telegram keeps reader controls below its buttons and Back returns to the shelf', async ({
  page,
  isMobile,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('reader-tour:me', 'seen');
    if (!location.hash.includes('tgWebAppData')) return;
    window.Telegram = {
      WebApp: {
        initData: 'start_param=reading&hash=test',
        ready() {},
        expand() {},
        BackButton: {
          show() {},
          hide() {},
          onClick: (back) => window.addEventListener('telegramBack', back),
          offClick: (back) => window.removeEventListener('telegramBack', back),
        },
      },
    };
  });
  await page.route('**/user/telegram/login', (route) => route.fulfill({ json: { linked: true } }));
  const shelf = await openShelf(page, 1, '/#tgWebAppData=launch');
  await upload(page, shelf);
  await page.route('**/api/reader/active-1/notes', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/reader/active-1/file?*', (route) =>
    route.fulfill({ body: pdf(false, 400, undefined, 8) }),
  );
  const read = page.getByRole('link', { name: 'Читать', exact: true });
  await read.click();
  await expect(page.locator('[data-reader-page="7"] canvas')).toBeVisible();
  if (isMobile) await page.touchscreen.tap(160, 350);
  await page.addStyleTag({
    content: `:root {
      --tg-safe-area-inset-top: ${isMobile ? 24 : 0}px;
      --tg-content-safe-area-inset-top: 56px;
    }`,
  });
  for (const control of [
    page.getByRole('link', { name: '← Мои книги' }),
    page.getByRole('button', { name: 'Посмотреть личные заметки' }),
    page.getByRole('button', { name: 'Настройки чтения' }),
  ]) {
    await expect(control).toBeVisible();
    expect.soft((await control.boundingBox()).y).toBeGreaterThanOrEqual(isMobile ? 80 : 56);
  }

  await page.evaluate(() => window.dispatchEvent(new Event('telegramBack')));
  await expect(page).toHaveURL('/activeBooks');
  await expect(read).toBeVisible();
});

test('upload refreshes the shelf even with an older focus request in flight', async ({ page }) => {
  const shelf = await openShelf(page);
  let pending;
  await page.route('**/graphql', (route) => {
    if (!pending && route.request().postDataJSON().query.includes('libraryPage(')) {
      pending = route;

      return;
    }

    return route.fallback();
  });
  await page.clock.setFixedTime(new Date(Date.now() + 30_000));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(() => !!pending).toBe(true);
  await upload(page, shelf);
  await pending.fulfill({ json: { data: { activeBooks: { totalCount: 0, items: [] } } } });
  await expect(page.getByRole('link', { name: 'Читать', exact: true })).toBeVisible();
  expect(shelf.positions).toBe(0);
});
