import { test, expect } from '@playwright/test';
import { mockBookDna } from './dna.js';

test.beforeEach(async ({ page }) => {
  await mockBookDna(page);
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
});

async function mockBookQuotes(page, { count = 8, owner = 'author', secondBatch } = {}) {
  const quotes = Array.from({ length: count }, (_, i) => ({
    id: 'q' + i,
    note: 'Quote ' + (i + 1),
    bookId: 'b1',
    bookTitle: 'A book',
    userId: owner,
    userName: 'Author',
    likesCount: 0,
    hasLike: false,
    bookCoverUrl: null,
    bookOpenLibraryCoverId: null,
    activeBookId: null,
    quoteFileVersion: null,
    quoteLocation: null,
  }));
  await page.route('**/graphql', async (route) => {
    const { variables, operationName } = route.request().postDataJSON();
    if (operationName === 'Quotes' && variables.skip === 4) await secondBatch;
    const items =
      operationName === 'Quotes'
        ? quotes.slice(variables.skip, variables.skip + variables.take)
        : [];

    return route.fulfill({
      json: {
        data: {
          notifications: { totalCount: 0, items: [] },
          bookById: [
            {
              id: 'b1',
              title: 'A book',
              description: 'A description',
              isDescriptionMachineTranslated: false,
              isActiveBook: true,
              coverUrl: null,
              hasOpinion: false,
              averageRating: 0,
              bookOpinionsCount: 0,
              bookAuthors: [],
              bookCategories: [],
            },
          ],
          bookOpinions: { totalCount: 0, items: [] },
          quotes: { totalCount: quotes.length, items },
        },
      },
    });
  });

  return quotes;
}

test('liking a quote on the second batch keeps the expanded book quotes visible', async ({
  page,
}) => {
  const quotes = await mockBookQuotes(page);
  await page.route('**/bookNote/q4/like', (route) => {
    Object.assign(quotes[4], { hasLike: true, likesCount: 1 });

    return route.fulfill({ status: 204 });
  });
  await page.goto('/book?bookId=b1');
  const list = page.locator('#quotes');
  await page.getByRole('link', { name: 'Цитаты' }).press('Enter');
  await expect(list).toBeInViewport();
  await list.getByRole('button', { name: 'Загрузить ещё' }).click();
  const fifth = list.getByRole('listitem').filter({ hasText: 'Quote 5' });
  await expect(fifth).toBeVisible();
  await expect(list.getByRole('listitem')).toHaveCount(8);
  await fifth.getByRole('button', { name: 'Нравится' }).click();
  await expect.poll(() => quotes[4].hasLike).toBe(true);
  await expect
    .poll(
      async () =>
        (await fifth.count()) === 0 ||
        (await fifth.getByRole('button', { name: 'Убрать лайк' }).count()) > 0,
    )
    .toBe(true);
  await expect(list.getByRole('listitem')).toHaveCount(8);
  await expect(fifth.getByRole('button', { name: 'Убрать лайк' })).toBeVisible();
});

test('deleting a quote keeps the other loaded quotes visible', async ({ page }) => {
  const quotes = await mockBookQuotes(page, { owner: 'me' });
  await page.route('**/bookNote/q4', (route) => {
    expect(route.request().method()).toBe('DELETE');
    quotes.splice(4, 1);

    return route.fulfill({ status: 204 });
  });
  await page.goto('/book?bookId=b1#quotes');
  const list = page.locator('#quotes');
  await expect(list).toBeInViewport();
  await list.getByRole('button', { name: 'Загрузить ещё' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(8);
  const fifth = list.getByRole('listitem').filter({ hasText: 'Quote 5' });
  await fifth.getByRole('button', { name: 'Удалить цитату' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(fifth).toHaveCount(0);
  await expect(list.getByRole('listitem')).toHaveCount(7);
  await expect(list.getByText('Quote 8')).toBeVisible();
});

test('double clicking load more while quotes are pending appends the batch once', async ({
  page,
}) => {
  let release;
  const secondBatch = new Promise((resolve) => {
    release = resolve;
  });
  await mockBookQuotes(page, { count: 12, secondBatch });
  await page.goto('/book?bookId=b1');
  const list = page.locator('#quotes');
  await list.scrollIntoViewIfNeeded();
  const more = list.getByRole('button', { name: 'Загрузить ещё' });
  await expect(list.getByRole('listitem')).toHaveCount(4);
  try {
    await more.dblclick();
  } finally {
    release();
  }

  await expect(list.getByText('Quote 8', { exact: true }).first()).toBeVisible();
  await expect(list.getByText('Quote 5', { exact: true })).toHaveCount(1);
  await expect(list.getByRole('listitem')).toHaveCount(8);
  await more.click();
  await expect(list.getByText('Quote 12')).toBeVisible();
});

test('post preview preserves a single blank line between paragraphs', async ({ page }) => {
  await page.route('**/graphql', (route) =>
    route.fulfill({ json: { data: { notifications: { totalCount: 0, items: [] } } } }),
  );
  await page.route('**/api/feed/list?avatarUrls=true', (route) =>
    route.fulfill({ json: { items: [], before: null } }),
  );
  await page.goto('/feed');
  await page.getByRole('button', { name: 'Создать пост' }).click();
  const editor = page.getByRole('textbox', { name: 'Текст поста' });
  await editor.click();
  await editor.fill('First paragraph');
  await editor.press('End');
  await editor.press('Enter');
  await editor.press('Enter');
  await page.keyboard.insertText('Last paragraph');
  const paragraphDistance = (field) => {
    const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
    const tops = [];
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      for (const rect of range.getClientRects()) tops.push(rect.top);
    }

    return Math.round((tops.at(-1) - tops[0]) / parseFloat(getComputedStyle(field).lineHeight));
  };

  // The opening animation scales screen coordinates while CSS line-height stays unscaled.
  await expect(page.locator('.ant-modal.post-composer')).toHaveCSS('transform', 'none');
  expect(await editor.evaluate(paragraphDistance)).toBe(2);
  await page.getByText('Предпросмотр', { exact: true }).click();
  const preview = page.locator('.post-composer .post-article .post-text');
  await expect(preview).toBeVisible();
  expect(await preview.evaluate(paragraphDistance)).toBe(2);
});
