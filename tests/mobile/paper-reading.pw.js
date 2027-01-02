import { test, expect } from '@playwright/test';
import { mockBookDna } from './dna.js';

test('adds a paper book and resumes its saved page from My books', async ({ page }) => {
  let currentPage = null;
  let timeOfUpdate = '2026-01-01T00:00:00.123456Z';
  const book = {
    id: 'book',
    title: 'Бумажная книга',
    publicEditionId: 'edition',
    description: '',
    bookAuthors: [],
    bookCategories: [],
    coverUrl: null,
    averageRating: 0,
    bookOpinionsCount: 0,
    hasOpinion: false,
  };

  await mockBookDna(page);
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'user', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          bookById: [{ ...book, isActiveBook: currentPage !== null }],
          activeBooks: {
            totalCount: 1,
            items: [
              {
                id: 'active',
                paperPageCount: 200,
                hasFile: false,
                readingFraction: currentPage / 200,
                timeOfUpdate,
                book,
              },
            ],
          },
          notifications: { totalCount: 0, items: [] },
          bookOpinions: { totalCount: 0, items: [] },
          quotes: { totalCount: 0, items: [] },
          bookNotes: { totalCount: 0, items: [] },
        },
      },
    }),
  );
  await page.route('**/api/reader/paper', (route) => {
    const data = route.request().postDataJSON();
    expect(data).toEqual({ bookId: 'book', totalPages: 200, currentPage: 20 });
    currentPage = data.currentPage;

    return route.fulfill({ json: { activeBookId: 'active' } });
  });
  await page.route(/\/api\/reader\/paper\/active\/page\?/, (route) => {
    expect(new URL(route.request().url()).searchParams.get('expectedUpdate')).toBe(timeOfUpdate);
    currentPage = route.request().postDataJSON();
    timeOfUpdate = '2026-01-02T00:00:00.123456Z';

    return route.fulfill({ status: 204 });
  });
  await page.goto('/book?bookId=book');
  await page.getByRole('button', { name: 'Читать сейчас' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Выбрать полки' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  const formats = dialog.getByRole('radiogroup', { name: 'Формат чтения' });
  const onSite = formats.getByRole('radio', { name: 'Читать на сайте' });
  await expect(onSite).toBeChecked();
  const rows = formats.locator('label');
  await expect(rows).toHaveCount(4);
  for (const row of await rows.all()) {
    const size = await row.evaluate((el) => ({
      height: el.offsetHeight,
      fits: el.scrollWidth <= el.clientWidth && el.clientWidth <= el.parentElement.clientWidth,
    }));
    expect(size.height).toBeGreaterThanOrEqual(44);
    expect(size.fits).toBe(true);
  }

  await onSite.press('ArrowDown');
  await expect(formats.getByRole('radio', { name: 'Загрузить файл' })).toBeChecked();
  await dialog.getByText('Читаю самостоятельно', { exact: true }).click();
  await expect(formats.getByRole('radio', { name: 'Читаю самостоятельно' })).toBeChecked();
  await dialog.getByLabel('Всего страниц').fill('200');
  await dialog.getByLabel('Текущая страница').fill('20');
  await dialog.getByRole('button', { name: 'Добавить книгу' }).click();
  await expect(dialog.getByText('Книга добавлена')).toBeVisible();
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).last().click();
  await page.goto('/activeBooks');
  for (const [from, to] of [
    [20, 74],
    [74, 42],
  ]) {
    await expect(page.getByText(`Страница ${from} из 200`)).toBeVisible();
    await expect(page.getByLabel('Текущая страница')).toHaveCount(0);
    await page.getByRole('button', { name: 'Обновить прогресс' }).click();
    await expect(dialog.getByLabel('Текущая страница')).toHaveValue(String(from));
    await dialog.getByLabel('Текущая страница').fill(String(to));
    await dialog.getByRole('button', { name: 'Сохранить' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(`Страница ${to} из 200`)).toBeVisible();
    await page.reload();
  }

  await expect(page.getByText('Страница 42 из 200')).toBeVisible();
});
