import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test('reader navigation shares the header row on wide screens without overlapping controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.setContent(`
    <style>${readFileSync('src/components/reader/reader.css', 'utf8')}</style>
    <div class="reader-overlay">
      <header class="reader-header">
        <div class="reader-header-left"><a href="#">My books</a><span class="reader-hide-panels">Hide panels</span>
        <strong class="reader-filename">A very long book filename that should be truncated.epub</strong></div>
        <div class="reader-actions">
          <button class="reader-open-notes">View private notes</button>
          <button class="reader-settings-button ant-btn">Settings</button>
        </div>
      </header>
      <div class="reader-toolbar-host">
      <div class="reader-viewer-toolbar"><button>Previous</button><select><option>Chapter</option></select><button>Next</button></div></div>
    </div>
  `);
  const header = await page.locator('.reader-header').boundingBox();
  const toolbar = await page.locator('.reader-viewer-toolbar').boundingBox();
  const filename = await page.locator('.reader-filename').boundingBox();
  const notes = await page.locator('.reader-open-notes').boundingBox();
  expect(toolbar.y + toolbar.height / 2).toBeCloseTo(header.y + header.height / 2, 0);
  expect(filename.x + filename.width).toBeLessThanOrEqual(toolbar.x);
  expect(toolbar.x + toolbar.width).toBeLessThanOrEqual(notes.x);

  await page.setViewportSize({ width: 700, height: 800 });
  const narrowHeader = await page.locator('.reader-header').boundingBox();
  const narrowToolbar = await page.locator('.reader-viewer-toolbar').boundingBox();
  expect(narrowToolbar.y).toBeGreaterThanOrEqual(narrowHeader.y + narrowHeader.height);
});
