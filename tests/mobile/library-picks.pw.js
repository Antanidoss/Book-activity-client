import { expect, test } from '@playwright/test';
import { expectRoundedSelection } from './segmented.js';

const items = Array.from({ length: 8 }, (_, i) => ({
  id: String(i),
  title: i === 0 ? 'Кража' : 'Мастер и Маргарита · ' + (i + 1),
  imageDataBase64: null,
  openLibraryCoverId: null,
  averageRating: 4.8,
  bookOpinionsCount: i === 7 ? 12345678 : 112,
  bookAuthors: [{ author: { firstName: 'Михаил', surname: 'Булгаков' } }],
  isActiveBook: false,
}));

test('browse compact picks, expand a row and find a book outside the recommendations', async ({
  page,
  isMobile,
}) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  const searches = [];
  await page.route('**/graphql', (route) => {
    const { query, variables } = route.request().postDataJSON();
    if (query.includes('books(')) searches.push(variables);
    const results = variables.search ? [{ ...items[0], title: 'Солярис' }] : items;

    return route.fulfill({
      json: {
        data: {
          libraryPicks: [
            { kind: 'PERSONAL', items },
            { kind: 'RECENT', items: [{ ...items[0], id: 'new', title: 'Дюна' }] },
          ],
          books: { items: results, totalCount: results.length },
          notifications: { items: [], totalCount: 0 },
        },
      },
    });
  });
  await page.goto('/books');
  const section = page.getByRole('region', { name: 'Для вас' });
  const cards = section.getByRole('article');
  await expect(cards).toHaveCount(8);
  const sections = page.getByRole('radiogroup', { name: 'Раздел библиотеки' });
  await expectRoundedSelection(sections, 'Подборки');
  expect(searches).toEqual([]);
  const showAll = section.getByRole('button', { name: 'Все · Для вас' });
  for (const width of isMobile ? [430, 390, 320] : [1024, 1920, 2560, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(cards.nth(2)).toBeInViewport({ ratio: 1 });
    const title = await cards.first().getByRole('heading').boundingBox();
    const author = await cards.first().getByText('Михаил Булгаков').boundingBox();
    expect(author.y - title.y).toBeLessThan(30);
    const rating = await cards.first().getByText('4.8', { exact: true }).boundingBox();
    expect(rating.y - author.y).toBeLessThan(30);
    expect((await cards.first().boundingBox()).y).toBe((await cards.nth(2).boundingBox()).y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width === 2560) {
      await expect(cards.last()).toBeInViewport({ ratio: 1 });
      await expect(showAll).toBeHidden();
    } else {
      await expect(showAll).toBeVisible();
    }
  }

  const before = await cards.first().boundingBox();
  await showAll.click();
  const collapse = section.getByRole('button', { name: 'Свернуть · Для вас' });
  await expect(collapse).toHaveAttribute('aria-expanded', 'true');
  expect(await cards.first().boundingBox()).toMatchObject({
    width: before.width,
    height: before.height,
  });
  const wrapped = isMobile ? cards.nth(3) : cards.last();
  expect((await wrapped.boundingBox()).y).toBeGreaterThan(before.y);
  await collapse.click();
  await expect(showAll).toBeVisible();
  expect((await cards.last().boundingBox()).y).toBe(before.y);
  if (!isMobile) {
    await showAll.click();
    await page.setViewportSize({ width: 2560, height: 900 });
    await expect(collapse).toBeHidden();
    await expect(showAll).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(showAll).toBeVisible();
  }

  await cards
    .first()
    .getByRole('button', { name: /Добавить в мои книги/ })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  const search = page.getByRole('searchbox', {
    name: 'Поиск книг по названию, автору, ISBN или метке',
  });
  await search.fill('Солярис');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: 'Солярис' })).toBeVisible();
  await expect(section).toHaveCount(0);
  expect(searches.at(-1)).toMatchObject({ search: 'Солярис', skip: 0, take: isMobile ? 30 : 20 });
  await page.getByText('Подборки', { exact: true }).click();
  await expect(search).toHaveValue('');
  await expect(section).toBeVisible();
  await page.getByText('Все книги', { exact: true }).click();
  await expectRoundedSelection(sections, 'Все книги');
  const catalog = page.getByRole('article');
  await expect(catalog).toHaveCount(8);
  await expect(catalog.nth(2)).toBeInViewport({ ratio: 1 });
  expect((await catalog.first().boundingBox()).y).toBe((await catalog.nth(2).boundingBox()).y);
  expect(searches.at(-1).search).toBeUndefined();
});

test('guest retries a failed request and sees only available sections', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  let attempts = 0;
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json:
        attempts++ === 0
          ? { errors: [{ message: 'internal diagnostic' }] }
          : { data: { libraryPicks: [{ kind: 'DAILY', items }] } },
    }),
  );
  await page.goto('/books');
  await expect(page.getByText('Не удалось загрузить подборки.')).toBeVisible();
  await expect(page.getByText('internal diagnostic')).toHaveCount(0);
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.getByRole('heading', { name: 'Подборка дня' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Для вас' })).toHaveCount(0);
});
