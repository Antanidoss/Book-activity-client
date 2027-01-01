import { test, expect } from '@playwright/test';
import { openReader } from './helpers.js';

test.describe.configure({ mode: 'parallel' });

async function publishAndReopenQuote(page, passage) {
  await page.getByRole('button', { name: 'Действия с выделением' }).click();
  await page.getByRole('button', { name: 'Опубликовать цитату' }).click();
  await expect(page.getByRole('textbox', { name: 'Цитата :' })).toHaveAttribute('readonly', '');
  expect(await passage.evaluate((el) => el.ownerDocument.getSelection().toString())).toBe('');
  const request = page.waitForRequest(
    (req) => req.url().includes('/bookNote/add') && req.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  const { quoteLocation, quoteFileVersion } = (await request).postDataJSON();
  expect(quoteFileVersion).toBe('v1');
  await page.goto('/reader/book?' + new URLSearchParams({ quoteFileVersion, quoteLocation }));

  return quoteLocation;
}

test.describe('published quotes', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/bookNote/add', (route) => route.fulfill({ json: { success: true } }));
  });

  for (const { pages, location, highlights } of [
    { pages: 1, location: 'pdf:1:2:18', highlights: ['selected passage'] },
    {
      pages: 2,
      location: 'pdf:1:2:2:18',
      highlights: ['selected passage in this book', 'A selected passage'],
    },
  ]) {
    test(
      pages === 1 ? 'reopens a highlighted PDF quote' : 'reopens a PDF quote spanning two pages',
      async ({ page }) => {
        await page.setViewportSize({ width: 1000, height: 800 * pages });
        await openReader(page, 'pdf', pages === 2);
        const spans = page.locator('.reader-pdf-text span');
        await expect(spans.first()).toHaveText('A selected passage in this book');
        if (pages === 2) await expect(spans).toHaveCount(2);
        await spans.evaluateAll((spans, pages) => {
          const range = document.createRange();
          range.setStart(spans[0].firstChild, 2);
          range.setEnd(spans[pages - 1].firstChild, 18);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          spans[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        }, pages);
        expect(await publishAndReopenQuote(page, spans.first())).toBe(location);
        await expect
          .poll(() =>
            page.evaluate(() =>
              [...(CSS.highlights.get('reader-quote') ?? [])].map((range) => range.toString()),
            ),
          )
          .toEqual(highlights);
      },
    );
  }

  test('publishes an EPUB selection and reopens its highlighted location', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await openReader(page, 'epub', false);
    const frame = page.frameLocator('.reader-epub-pages iframe').first();
    await expect(page.locator('[data-reader-turn=next]')).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Вперёд', exact: true })).toHaveCount(0);
    await expect(frame.locator('p')).toBeVisible();
    await frame.locator('p').evaluate((p) => {
      const range = p.ownerDocument.createRange();
      const text = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode();
      range.setStart(text, 0);
      range.setEnd(text, 10);
      const selection = p.ownerDocument.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    expect(await publishAndReopenQuote(page, frame.locator('p'))).toMatch(/^epubcfi\(/);
    await expect(page.locator('.reader-epub-pages iframe').first()).toBeVisible();
    await expect(page.locator('.reader-epub-pages svg .quote-highlight')).toHaveCount(1);
  });
});
