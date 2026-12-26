import { expect, test } from '@playwright/test';

async function openShelf(page) {
  const shelf = { hasFile: false, positions: 0, pages: 0 };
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
        totalCount: 1,
        items: [
          {
            id: 'active-1',
            hasFile,
            readingFraction: hasFile ? 0.7 : 0.4,
            book: {
              id: 'b1',
              title: 'Travels',
              hasOpinion: false,
              coverUrl: null,
              openLibraryCoverId: null,
              averageRating: 0,
            },
          },
        ],
      },
    };

    return route.fulfill({ json: { data } });
  });
  await page.goto('/activeBooks');
  await expect(page.getByRole('button', { name: 'Добавить файл книги' })).toBeVisible();
  await expect(page.getByText('40%', { exact: true })).toBeVisible();
  expect(shelf.positions).toBe(0);
  expect(shelf.pages).toBe(1);

  return shelf;
}

test('the shelf refreshes on focus and only the reader requests the position', async ({ page }) => {
  const shelf = await openShelf(page);
  shelf.hasFile = true;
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

test('upload refreshes the shelf even with an older focus request in flight', async ({ page }) => {
  const shelf = await openShelf(page);
  await page.route('**/api/reader/active-1/file?*', (route) => {
    shelf.hasFile = true;

    return route.fulfill({ status: 204 });
  });
  let pending;
  await page.route('**/graphql', (route) => {
    if (!pending && route.request().postDataJSON().query.includes('libraryPage(')) {
      pending = route;

      return;
    }

    return route.fallback();
  });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(() => !!pending).toBe(true);
  await page.locator('#book-file-active-1').setInputFiles({
    name: 'travel.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('pdf'),
  });
  await expect(page.getByText('70%', { exact: true })).toBeVisible();
  await pending.fulfill({ json: { data: { activeBooks: { totalCount: 0, items: [] } } } });
  await expect(page.getByRole('link', { name: 'Читать', exact: true })).toBeVisible();
  expect(shelf.positions).toBe(0);
});
