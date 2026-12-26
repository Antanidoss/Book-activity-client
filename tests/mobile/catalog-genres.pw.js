import { expect, test } from '@playwright/test';

test('a guest can share a topic, page through results, combine filters and clear them', async ({
  page,
}) => {
  const tag = 'Искусственный интеллект & машинное обучение';
  const book = {
    id: 'source',
    title: 'Книга',
    bookAuthors: [],
    bookCategories: [{ category: { id: 'science', title: 'Научная литература' } }],
    bookOpinionsCount: 0,
    averageRating: 0,
    isActiveBook: false,
    isWanted: false,
    hasOpinion: false,
    imageDataBase64: null,
    openLibraryCoverId: null,
    description: 'Описание книги',
    isDescriptionMachineTranslated: false,
    isbn: null,
  };
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) => {
    const { query, variables } = route.request().postDataJSON();
    const filtered = /\btags:\s*\$tags/.test(query);
    if (filtered && variables.tags?.[0] !== tag) {
      return route.fulfill({ json: { errors: [{ message: 'Unexpected tag argument' }] } });
    }

    const title = filtered
      ? variables.search || (variables.skip ? 'Следующая книга' : 'Первая книга')
      : 'Весь каталог';
    const empty = { items: [], totalCount: 0 };

    return route.fulfill({
      json: {
        data: {
          bookById: [book],
          bookTags: [tag],
          libraryPicks: [{ kind: 'RECENT', items: [book] }],
          bookOpinions: empty,
          quotes: empty,
          books: { items: [{ ...book, title }], totalCount: filtered ? 41 : 1 },
        },
      },
    });
  });
  await page.goto('/book?bookId=source');
  await expect(page.getByRole('button', { name: 'Научная литература' })).toBeVisible();
  const link = page.getByRole('link', { name: tag });
  await expect(link).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await link.press('Enter');
  await expect(page.getByRole('heading', { name: 'Первая книга' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(new URL(page.url()).searchParams.get('tag')).toBe(tag);
  await page.reload();
  await page.locator('.ant-pagination-item-2').click();
  await expect(page.getByRole('heading', { name: 'Следующая книга' })).toBeVisible();
  const search = page.getByRole('searchbox', {
    name: 'Поиск книг по названию, автору, ISBN или метке',
  });
  await search.fill('Атом');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: 'Атом' })).toBeVisible();
  await expect(page.locator('.ant-pagination-item-active')).toHaveText('1');
  await page.getByRole('button', { name: `Убрать метку «${tag}»` }).click();
  await expect(page.getByRole('heading', { name: 'Весь каталог' })).toBeVisible();
  await expect(search).toHaveValue('Атом');
  expect(new URL(page.url()).searchParams.has('tag')).toBe(false);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Атом' })).toBeVisible();
  if (page.viewportSize().width < 768) {
    await page.getByRole('button', { name: 'Фильтры книг' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Сбросить' }).click();
  } else {
    await page.getByRole('button', { name: 'Очистить фильтры' }).click();
  }

  await expect(page.getByRole('heading', { name: 'Недавно в библиотеке' })).toBeVisible();
  await expect(search).toHaveValue('');
  expect(new URL(page.url()).searchParams.has('tag')).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const title = page.getByRole('heading', { name: 'Книга', exact: true });
  const dimensions = await title.evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    lineHeight: parseFloat(getComputedStyle(element).lineHeight),
  }));
  expect(dimensions.height).toBeCloseTo(dimensions.lineHeight, 0);
});

test('the catalogue search finds a book by a partial topic tag', async ({ page }) => {
  const searches = [];
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) => {
    const { variables } = route.request().postDataJSON();
    if (variables?.search) searches.push(variables.search);

    return route.fulfill({
      json: {
        data: {
          books: {
            items: [
              {
                id: 'tagged',
                title: 'Книга по метке',
                bookAuthors: [],
                bookOpinionsCount: 0,
                averageRating: 0,
                isActiveBook: false,
                imageDataBase64: null,
                openLibraryCoverId: null,
              },
            ],
            totalCount: 1,
          },
        },
      },
    });
  });
  await page.goto('/books?view=all');
  const search = page.getByRole('searchbox', {
    name: 'Поиск книг по названию, автору, ISBN или метке',
  });
  await expect(search).toHaveAttribute('placeholder', 'Название, автор, ISBN или метка');
  await search.fill('маркет');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: 'Книга по метке' })).toBeVisible();
  expect(searches).toContain('маркет');
});

test('the tag filter suggests names, applies several tags and restores them from the URL', async ({
  page,
}) => {
  const tags = [];
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) => {
    const { variables } = route.request().postDataJSON();
    if (variables?.title !== undefined)
      return route.fulfill({
        json: {
          data: {
            tagSuggestions: ['Научная фантастика', 'Схемы'].filter((name) =>
              name.toLowerCase().includes(variables.title.toLowerCase()),
            ),
          },
        },
      });

    if (variables?.tags) tags.push(variables.tags);

    return route.fulfill({
      json: {
        data: {
          books: {
            items: [
              {
                id: 'tagged',
                title: 'Найдено по точной метке',
                bookAuthors: [],
                bookOpinionsCount: 0,
                averageRating: 0,
                isActiveBook: false,
                imageDataBase64: null,
                openLibraryCoverId: null,
              },
            ],
            totalCount: 1,
          },
        },
      },
    });
  });
  await page.goto('/books?view=all');
  if (page.viewportSize().width < 768)
    await page.getByRole('button', { name: 'Фильтры книг' }).click();
  const search = page.getByRole('combobox', { name: 'Метки' });
  await search.click();
  await search.fill('ФАНТ');
  const options = page.locator('.ant-select-item-option');
  await expect(options).toHaveText(['Научная фантастика']);
  await search.press('Enter');
  await search.fill('сх');
  await options.getByText('Схемы').click();
  await page.keyboard.press('Escape');
  if (page.viewportSize().width < 768) {
    expect(tags).toEqual([]);
    await page.getByRole('button', { name: 'Показать книги' }).click();
  }

  const selected = ['Научная фантастика', 'Схемы'];
  await expect.poll(() => tags.at(-1)).toEqual(selected);
  expect(new URL(page.url()).searchParams.getAll('tag')).toEqual(selected);
  await page.reload();
  await page.getByRole('button', { name: 'Убрать метку «Схемы»' }).click();
  await expect.poll(() => tags.at(-1)).toEqual([selected[0]]);
  await page.goBack();
  await expect.poll(() => tags.at(-1)).toEqual(selected);
});

test('readers can select a genre from the catalogue filter', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          books: { items: [], totalCount: 0 },
          categories: {
            items: [
              { id: 'fantasy', title: 'Фантастика' },
              { id: 'history', title: 'История' },
            ],
          },
        },
      },
    }),
  );
  await page.goto('/books');
  if (page.viewportSize().width < 768)
    await page.getByRole('button', { name: 'Фильтры книг' }).click();
  const input = page.getByRole('combobox', { name: 'Категории' });
  await input.click();
  await input.fill('Фант');
  await page.locator('.ant-select-item-option').getByText('Фантастика').click({ timeout: 4000 });
  await page.locator('.ant-select-item-option').getByText('История').click();
  await page.keyboard.press('Escape');
  if (page.viewportSize().width < 768) {
    await page.getByRole('button', { name: 'Показать книги' }).click();
  }

  const fantasy = page.getByRole('button', { name: 'Фантастика ×' });
  const history = page.getByRole('button', { name: 'История ×' });
  await expect(fantasy).toBeVisible();
  await expect(history).toBeVisible();
  await fantasy.click();
  await expect(fantasy).toHaveCount(0);
  await expect(history).toBeVisible();
  await page.getByRole('button', { name: 'Очистить фильтры' }).click();
  await expect(history).toHaveCount(0);
});

test('a failed genre search tells the reader to retry in the catalogue filter', async ({
  page,
}) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) => {
    const variables = route.request().postDataJSON().variables;
    if (variables?.title === 'Фант')
      return route.fulfill({ json: { errors: [{ message: 'Category search unavailable' }] } });

    return route.fulfill({ json: { data: { books: { items: [], totalCount: 0 } } } });
  });
  await page.goto('/books');
  if (page.viewportSize().width < 768)
    await page.getByRole('button', { name: 'Фильтры книг' }).click();
  const result = page.waitForResponse(
    (response) =>
      response.url().endsWith('/graphql') &&
      response.request().postDataJSON()?.variables?.title === 'Фант',
  );
  const input = page.getByRole('combobox', { name: 'Категории' });
  await input.click();
  await input.fill('Фант');
  expect((await (await result).json()).errors).toHaveLength(1);
  await expect(
    page.getByText('Не удалось загрузить варианты. Повторите поиск.', { exact: true }),
  ).toBeVisible();
});

test('rating works by keyboard on desktop and supports cancel, apply and reset on mobile', async ({
  page,
}) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({ json: { data: { books: { items: [], totalCount: 0 } } } }),
  );
  await page.goto('/books');
  if (page.viewportSize().width >= 768) {
    const rating = page.getByRole('button', { name: 'Рейтинг', exact: true });
    await rating.press('Enter');
    await expect(page.getByRole('slider').first()).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('slider', { name: 'Минимальный рейтинг' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('button', { name: 'Рейтинг: 0,5–5 ×' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(rating).toBeFocused();
    await expect(page.getByRole('slider')).toHaveCount(0);

    return;
  }

  const open = page.getByRole('button', { name: 'Фильтры книг' });
  await open.click();
  await expect(page.locator('.ant-drawer-bottom')).toBeVisible();
  const preset = page.getByRole('button', { name: '4,5+' });
  await preset.click();
  await page.keyboard.press('Escape');
  const tag = page.getByRole('button', { name: 'Рейтинг: 4,5–5 ×' });
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(tag).toHaveCount(0);
  await open.click();
  await expect(preset).toHaveAttribute('aria-pressed', 'false');
  await preset.click();
  await page.getByRole('button', { name: 'Показать книги' }).click();
  await expect(tag).toBeVisible();
  await open.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Сбросить' }).click();
  await expect(tag).toHaveCount(0);
});
