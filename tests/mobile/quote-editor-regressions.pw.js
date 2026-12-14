import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
});

test('liking a quote on the second batch keeps the expanded book quotes visible', async ({
  page,
}) => {
  let liked = false;
  const quotes = Array.from({ length: 8 }, (_, i) => ({
    id: 'q' + i,
    note: 'Quote ' + (i + 1),
    bookId: 'b1',
    bookTitle: 'A book',
    userId: 'author',
    userName: 'Author',
    likesCount: 0,
    hasLike: false,
    bookImageDataBase64: null,
    bookOpenLibraryCoverId: null,
    activeBookId: null,
    quoteFileVersion: null,
    quoteLocation: null,
  }));
  await page.route('**/bookNote/q4/like', (route) => {
    liked = true;

    return route.fulfill({ status: 204 });
  });
  await page.route('**/graphql', (route) => {
    const { variables, operationName } = route.request().postDataJSON();
    const items =
      operationName === 'Quotes'
        ? quotes
            .slice(variables.skip, variables.skip + variables.take)
            .map((quote) =>
              quote.id === 'q4' && liked ? { ...quote, likesCount: 1, hasLike: true } : quote,
            )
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
              imageDataBase64: '',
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
  await page.goto('/book?bookId=b1');
  const list = page.locator('#quotes');
  await list.getByRole('button', { name: 'Загрузить ещё' }).click();
  const fifth = list.getByRole('listitem').filter({ hasText: 'Quote 5' });
  await expect(fifth).toBeVisible();
  await expect(list.getByRole('listitem')).toHaveCount(8);
  await fifth.getByRole('button', { name: 'Нравится' }).click();
  await expect.poll(() => liked).toBe(true);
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

test('post preview preserves a single blank line between paragraphs', async ({ page }) => {
  await page.route('**/graphql', (route) =>
    route.fulfill({ json: { data: { notifications: { totalCount: 0, items: [] } } } }),
  );
  await page.route('**/api/feed/list', (route) =>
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
