import { test, expect } from '@playwright/test';
import { expectRoundedSelection } from './segmented.js';

const pixel =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

test('feed opens the post editor and displays book covers and quotes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('language', 'en'));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          notifications: { items: [], totalCount: 0 },
          books: {
            items: [
              { id: 'b1', title: 'First book' },
              { id: 'b2', title: 'Second book' },
            ],
            totalCount: 2,
          },
        },
      },
    }),
  );
  await page.route('**/api/feed/list?avatarUrls=true', (route) => {
    const { before } = route.request().postDataJSON();
    if (before) return route.fulfill({ json: { before, items: [] } });

    return route.fulfill({
      json: {
        before: '2026-01-02T00:00:00Z',
        items: [
          {
            type: 'post',
            id: 'post',
            userId: 'other',
            userName: 'Jane',
            avatarDataBase64: pixel,
            title: 'A post',
            preview: 'A short introduction',
            hasCover: true,
            imageCount: 2,
            content: JSON.stringify([{ text: 'Reading notes. '.repeat(160) }]),
            viewCount: 12,
            createdAt: '2026-01-01T00:00:00Z',
            following: true,
            books: [
              { id: 'b1', title: 'First book', coverUrl: '/api/books/b1/cover?v=1' },
              {
                id: 'b2',
                title: 'Second book ' + 'Сверхдлинноеназвание'.repeat(5),
                coverUrl: '/api/books/b2/cover?v=1',
              },
            ],
          },
          {
            type: 'quote',
            id: 'quote',
            userId: 'other',
            userName: 'Jane',
            content: 'A quote',
            viewCount: 0,
            createdAt: '2026-01-01T00:00:00Z',
            following: true,
          },
        ],
      },
    });
  });
  await page.route('**/api/books/*/cover-300-1.webp', (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from(pixel, 'base64') }),
  );
  await page.route('**/api/feed/posts/post/cover', (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from(pixel, 'base64') }),
  );
  await page.route('**/api/feed/views', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/feed/posts/validate-image', (route) => {
    const invalid = route.request().postDataBuffer().includes(Buffer.from('wrong.jpg'));

    return invalid
      ? route.fulfill({ status: 400, json: { errorCode: 4009 } })
      : route.fulfill({ status: 204 });
  });
  await page.route('**/api/feed/posts', (route) => route.fulfill({ status: 204 }));
  await page.goto('/feed');
  await expect(page.getByRole('heading', { name: 'A post' })).toBeVisible();
  await expect(page.getByText('A short introduction')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Читать далее' })).toHaveAttribute(
    'href',
    '/post/post',
  );
  await expect(page.getByRole('button', { name: 'Действия с постом' })).toHaveCount(0);
  const cover = page.locator('article .post-cover');
  await expect(cover).toHaveCSS('object-fit', 'cover');
  const frame = await cover.boundingBox();
  expect(frame.width / frame.height).toBeCloseTo(16 / 9, 2);
  const viewCounts = page.locator('.feed-view-count');
  await expect(viewCounts).toHaveText(['12', '0']);
  await expect(page.getByRole('heading', { name: 'Лента', exact: true })).toHaveCount(0);
  await expect(viewCounts.first().getByRole('img', { name: 'Просмотры' })).toBeVisible();
  const comments = await page
    .getByRole('button', { name: 'Комментарии', exact: true })
    .boundingBox();
  const count = await viewCounts.first().boundingBox();
  expect(count.x).toBeGreaterThan(comments.x + comments.width);
  expect(count.y + count.height / 2).toBeCloseTo(comments.y + comments.height / 2, 0);
  await expect(page.getByRole('link', { name: 'First book' })).toHaveAttribute(
    'href',
    '/book?bookId=b1',
  );
  await expect(page.getByRole('img', { name: 'First book' })).toHaveJSProperty('naturalWidth', 1);
  await expect(page.getByRole('img', { name: 'Second book' })).toBeVisible();
  const longTitle = page.getByRole('link', { name: /Second book/ });
  await expect(longTitle).toBeVisible();
  expect(await longTitle.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const mention = page.getByRole('link', { name: 'First book' });
  const color = await mention.evaluate((e) => getComputedStyle(e).color);
  await mention.hover();
  await expect(mention).toHaveCSS('background-color', 'rgb(50, 72, 90)');
  await expect(mention).toHaveCSS('color', color);
  await expect(page.getByText('A quote')).toHaveCSS('font-family', /Georgia/);
  await page.getByRole('button', { name: 'Создать пост' }).click();
  await expect(page.getByRole('dialog', { name: 'Новый пост' })).toBeVisible();
  const mode = page.getByRole('radiogroup', { name: 'Режим редактора' });
  await expectRoundedSelection(mode, 'Редактор');
  await expect(page.getByRole('textbox', { name: 'Текст поста' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Заголовок поста' })).toHaveCSS(
    'font-size',
    /^(20|24)px$/,
  );
  await expect(page.getByRole('textbox', { name: 'Текст поста' })).toHaveCSS('font-size', '18px');
  const editor = page.getByRole('textbox', { name: 'Текст поста' });
  await editor.evaluate((el) => {
    el.innerHTML = '<h3>Start<blockquote><blockquote>Passage</blockquote></blockquote>End</h3>';
    el.focus();
    const text = el.querySelector('blockquote blockquote').firstChild;
    getSelection().collapse(text, text.length);
  });
  await editor.press('Enter');
  await page.keyboard.insertText('Normal paragraph');
  await expect(editor.locator(':scope > div')).toHaveText('Normal paragraph');
  await expect(editor.locator('h3')).toHaveText(['StartPassage', 'End']);
  await editor.evaluate((el) => el.replaceChildren());
  await editor.fill('Reading together. Original ending');
  await editor.evaluate((el) => {
    const range = document.createRange();
    range.setStart(el.firstChild, 8);
    range.setEnd(el.firstChild, 16);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  });
  await page.getByRole('button', { name: 'Цитата', exact: true }).click();
  await expect(editor.locator('blockquote')).toHaveText('together');
  await expect(editor.locator('blockquote')).toHaveCSS('font-family', /Georgia/);
  await editor.press('Shift+Enter');
  await page.keyboard.insertText('Second line');
  await expect(editor.locator('blockquote')).toContainText('Second line');
  await editor.press('Enter');
  await page.keyboard.insertText('After the quote');
  await expect(editor.locator('blockquote')).toHaveCount(1);
  await expect(editor.locator('blockquote')).not.toContainText('After the quote');
  await expect(editor).toContainText('After the quote');
  await page.getByRole('textbox', { name: 'Заголовок поста' }).fill('Reading notes');
  await page.getByRole('checkbox', { name: 'Добавить анонс для ленты' }).check();
  await page.getByRole('textbox', { name: 'Анонс для ленты' }).fill('Two books worth sharing');
  const upload = page.locator('input[type=file][multiple]');
  await upload.setInputFiles({
    name: 'too-large.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await expect(page.getByRole('alert')).toContainText('5 МБ');
  await editor.evaluate((field) => {
    field.focus();
    const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode;
      if (text.textContent.includes('Original ending')) {
        getSelection().collapse(text, text.textContent.indexOf(' ending'));

        return;
      }
    }

    throw new Error('Expected the original ending in the draft');
  });
  await upload.setInputFiles(
    ['wrong.jpg', 'first.png', 'remove.png', 'second.png'].map((name) => ({
      name,
      mimeType: 'image/png',
      buffer: Buffer.from(pixel, 'base64'),
    })),
  );
  for (let i = 0; i < 3; i++) {
    const imageDialog = page.getByRole('dialog', { name: 'Область изображения' });
    const currentDialog = await imageDialog.elementHandle();
    await imageDialog.getByRole('button', { name: 'Применить', exact: true }).click();
    await currentDialog.waitForElementState('hidden');
  }

  await expect(page.getByRole('alert')).toContainText('wrong.jpg — Неподдерживаемый формат');
  await expect(editor.getByAltText('wrong.jpg')).toHaveCount(0);
  await expect(editor.getByAltText('first.png')).toBeVisible();
  await expect(editor.getByAltText('second.png')).toBeVisible();
  await page.keyboard.type(' here');
  await expect(editor).toContainText(' here ending');
  await editor.getByRole('button', { name: 'Убрать remove.png' }).click();
  await expect(editor.getByAltText('remove.png')).toHaveCount(0);
  await editor.press('Control+z');
  await expect(editor.getByAltText('remove.png')).toBeVisible();
  await editor.getByRole('button', { name: 'Убрать remove.png' }).click();
  await expect(editor.getByAltText('remove.png')).toHaveCount(0);
  await editor.press('Control+End');
  await upload.setInputFiles({
    name: 'last.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pixel, 'base64'),
  });
  await page
    .getByRole('dialog', { name: 'Область изображения' })
    .getByRole('button', { name: 'Применить', exact: true })
    .click();
  await expect(editor.getByAltText('last.png')).toBeVisible();
  await page.keyboard.type('Last line');
  await expect(editor).toContainText('Last line');
  await page.locator('input[type=file]:not([multiple])').setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pixel, 'base64'),
  });
  const cropDialog = page.getByRole('dialog', { name: 'Область обложки' });
  await cropDialog.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(cropDialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Убрать обложку' })).toBeVisible();
  const books = page.getByRole('combobox', { name: 'Упомянуть книги' });
  await books.click();
  await page.locator('.ant-select-item-option').getByText('First book', { exact: true }).click();
  await books.click();
  await page.locator('.ant-select-item-option').getByText('Second book', { exact: true }).click();
  await expect(editor).toContainText('Reading together');
  await page.getByText('Предпросмотр', { exact: true }).click();
  await expectRoundedSelection(mode, 'Предпросмотр');
  const draft = page.getByRole('dialog').getByRole('article');
  await expect(draft.getByRole('heading', { name: 'Reading notes' })).toBeVisible();
  await expect(draft.locator('blockquote')).toContainText('Second line');
  await expect(draft.getByRole('img', { name: 'Иллюстрация 1' })).toHaveAttribute(
    'src',
    /^data:image/,
  );
  await expect(draft.getByText('Second book')).toBeVisible();
  await page.getByText('Редактор', { exact: true }).click();
  const request = page.waitForRequest(
    (req) => req.url().endsWith('/api/feed/posts') && req.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  const sent = await request;
  const form = await new Response(sent.postDataBuffer(), {
    headers: { 'content-type': sent.headers()['content-type'] },
  }).formData();
  expect(JSON.parse(form.get('content'))).toContainEqual(
    expect.objectContaining({ text: 'together', quote: true }),
  );
  const parts = JSON.parse(form.get('content'));
  expect(parts.find((part) => part.text === 'Second line')?.quote).toBe(true);
  expect(
    parts
      .filter((part) => !part.quote)
      .map((part) => part.text)
      .join(''),
  ).toContain('After the quote');
  const plainText = parts
    .filter((part) => !part.quote)
    .map((part) => part.text)
    .join('');
  expect(plainText).toContain('After the quote\n. Original here ending');
  expect(parts.map((part) => part.text ?? `[image ${part.imageIndex}]`).join('')).toContain(
    'Original[image 0][image 1] here ending',
  );
  expect(form.getAll('bookIds')).toEqual(['b1', 'b2']);
  expect(form.get('preview')).toBe('Two books worth sharing');
  const uploadedCover = form.get('cover');
  expect(uploadedCover.type).toBe('image/png');
  const coverSize = await page.evaluate(
    async (bytes) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
      const size = [bitmap.width, bitmap.height];
      bitmap.close();

      return size;
    },
    Array.from(new Uint8Array(await uploadedCover.arrayBuffer())),
  );
  expect(coverSize).toEqual([1200, 675]);
  expect(parts.filter((part) => part.imageIndex !== undefined)).toEqual([
    { imageIndex: 0 },
    { imageIndex: 1 },
    { imageIndex: 2 },
  ]);
  expect(form.getAll('images').map((file) => file.name)).toEqual([
    'first.png',
    'second.png',
    'last.png',
  ]);
  await expect(page.getByRole('dialog', { name: 'Новый пост' })).toBeHidden();
});

test('reviews load the author avatar and match post spacing around the date', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) => route.fulfill({ status: 401 }));
  const author = {
    userId: 'reader',
    userName: 'Reader',
    avatarUrl: '/api/feed/avatars/reader?v=1',
    createdAt: '2026-12-10',
  };
  await page.route('**/api/feed/avatars/reader?v=1', (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from(pixel, 'base64') }),
  );
  await page.route('**/api/feed/guest*', (route) =>
    route.fulfill({
      json: [
        { ...author, type: 'review', id: 'r', content: 'Great book', grade: 5 },
        { ...author, type: 'post', id: 'p', title: 'Post title', content: '[{"text":"Body"}]' },
      ],
    }),
  );
  await page.goto('/feed');
  const review = page.locator('#feed-item-review-r');
  const post = page.locator('#feed-item-post-p');
  await expect(review.locator('img')).toHaveJSProperty('naturalWidth', 1);

  async function gaps(card, content) {
    const avatar = await card.locator('img').boundingBox();
    const date = await card.locator('time').boundingBox();
    const body = await content.boundingBox();

    return [date.y - avatar.y - avatar.height, body.y - date.y - date.height];
  }

  const actual = await gaps(review, review.getByText('Great book'));
  const expected = await gaps(post, post.getByRole('heading', { name: 'Post title' }));
  expect(actual[0]).toBeCloseTo(expected[0], 0);
  expect(actual[1]).toBeCloseTo(expected[1], 0);
});

for (const preview of ['A shorter excerpt', null]) {
  test(`the feed adapts to card width ${preview ? 'with' : 'without'} an author excerpt`, async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('language', 'en'));
    await page.route('**/user/getCurrentUser', (route) => route.fulfill({ status: 401 }));
    const text = 'A sentence about a book. '.repeat(10).trim();
    await page.route('**/api/feed/guest*', (route) =>
      route.fulfill({
        json: [
          {
            type: 'post',
            id: 'fits',
            userId: 'reader',
            userName: 'Reader',
            title: 'Reading together',
            createdAt: '2026-12-10',
            content: JSON.stringify([{ text, quote: false }]),
            preview,
            imageCount: 0,
            following: false,
          },
        ],
      }),
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/feed');
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Лента', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Читать далее' })).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 700 });
    if (preview) {
      await expect(page.getByText(preview)).toBeVisible();
    } else {
      const beginning = page.locator('.post-excerpt');
      await expect(beginning).toContainText(text);
      expect(
        await beginning.evaluate((element) => element.scrollHeight > element.clientHeight),
      ).toBe(true);
    }

    await expect(page.getByRole('link', { name: 'Читать далее' })).toHaveAttribute(
      'href',
      '/post/fits',
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Читать далее' })).toHaveCount(0);
  });
}

test('authors can preview and publish numbered and bulleted lists', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('language', 'en'));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  let published = null;
  await page.route('**/api/feed/list?avatarUrls=true', (route) =>
    route.fulfill({ json: { items: published ? [published] : [], before: null } }),
  );
  await page.route('**/api/feed/posts', async (route) => {
    const req = route.request();
    const form = await new Response(req.postDataBuffer(), {
      headers: { 'content-type': req.headers()['content-type'] },
    }).formData();
    published = {
      type: 'post',
      id: 'post',
      userId: 'me',
      userName: 'Reader',
      title: form.get('title'),
      content: form.get('content'),
      createdAt: '2026-12-10',
      following: true,
    };
    await route.fulfill({ status: 204 });
  });
  await page.goto('/feed');
  await page.getByRole('button', { name: 'Создать пост' }).click();
  await page.getByRole('textbox', { name: 'Заголовок поста' }).fill('My reading list');
  const field = page.getByRole('textbox', { name: 'Текст поста' });
  await field.click();
  await page.getByRole('button', { name: 'Нумерованный список' }).click();
  await page.keyboard.type('First');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Жирный' }).click();
  await page.keyboard.type('Second');
  await page.getByRole('button', { name: 'Жирный' }).click();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Other books');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Маркированный список' }).click();
  await page.keyboard.type('Third');
  await field.evaluate((el) => {
    const [first, second] = el.querySelectorAll('ol li');
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(second, second.childNodes.length);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await page.getByRole('button', { name: 'Цитата', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('одного пункта списка');
  await expect(field.locator('ol > li')).toHaveText(['First', 'Second']);
  await page.getByText('Предпросмотр', { exact: true }).click();
  const preview = page.getByRole('dialog').locator('article');
  await expect(preview.locator('ol > li')).toHaveText(['First', 'Second']);
  await expect(preview.getByText('Second', { exact: true })).toHaveCSS('font-weight', '700');
  await expect(preview.locator('ul > li')).toHaveText(['Third']);
  await expect(preview.getByText('Other books', { exact: true })).toBeVisible();
  expect(published).toBeNull();
  await page.getByText('Редактор', { exact: true }).click();
  await expect(field.locator('ol > li')).toHaveText(['First', 'Second']);
  await field.press('Control+End');
  await page.keyboard.type(' book');
  await page.getByText('Предпросмотр', { exact: true }).click();
  await expect(preview.locator('ul > li')).toHaveText(['Third book']);
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  const card = page
    .locator('article')
    .filter({ has: page.getByRole('heading', { name: 'My reading list' }) });
  await expect(card.locator('ol > li')).toHaveText(['First', 'Second']);
  await expect(card.locator('ul > li')).toHaveText(['Third book']);
  const actions = page.getByRole('button', { name: 'Действия с постом' });
  await expect(actions).toBeVisible();
  const author = page.getByRole('link', { name: 'Reader', exact: true }).last();
  const authorBox = await author.boundingBox();
  const menuBox = await actions.boundingBox();
  expect(menuBox.x).toBeGreaterThan(authorBox.x + authorBox.width);
  expect(menuBox.y).toBeLessThan(authorBox.y + authorBox.height);
  expect(menuBox.y + menuBox.height).toBeGreaterThan(authorBox.y);
  await actions.focus();
  await actions.press('Enter');
  await expect(actions).toHaveAttribute('aria-expanded', 'true');
  const edit = page.getByRole('menuitem', { name: /Редактировать/ });
  await expect(edit).toBeVisible();
  await expect(edit).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(actions).toBeFocused();
  await expect(actions).toHaveAttribute('aria-expanded', 'false');
  await actions.click();
  await page.getByRole('menuitem', { name: /Удалить/ }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Удалить пост?' });
  await confirm.getByRole('button', { name: 'Отмена' }).click();
  await expect(card).toBeVisible();
  await page.route('**/api/feed/post/post?avatarUrls=true', (route) =>
    route.fulfill({ json: published }),
  );
  await actions.click();
  await edit.click();
  await expect(page.getByRole('dialog', { name: 'Редактировать пост' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Заголовок поста' })).toHaveValue(
    'My reading list',
  );
  const editor = page.getByRole('dialog', { name: 'Редактировать пост' });
  await expect.poll(() => editor.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Редактировать пост' })).toBeHidden();
  await expect(actions).toBeFocused();
});
