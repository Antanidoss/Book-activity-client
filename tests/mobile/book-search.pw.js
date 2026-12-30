import { expect, test } from '@playwright/test';

const items = Array.from({ length: 6 }, (_, index) => ({
  id: String(index + 1),
  title: 'Дюна ' + (index + 1),
  coverUrl: null,
  personalCoverUrl: null,
  openLibraryCoverId: null,
  bookAuthors: [{ author: { firstName: 'Фрэнк', surname: 'Герберт' } }],
  isActiveBook: false,
  averageRating: 0,
  bookOpinionsCount: 0,
}));

test.beforeEach(async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
});

test('suggestions stay current and support keyboard navigation and full results', async ({
  page,
}) => {
  let release;
  const slow = new Promise((resolve) => {
    release = resolve;
  });
  const requests = [];
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON();
    if (!query.includes('books('))
      return route.fulfill({
        json: { data: { libraryPicks: [], notifications: { items: [], totalCount: 0 } } },
      });
    requests.push(variables);
    if (variables.search === 'Д') await slow;
    if (variables.search === 'Ошибка')
      return route.fulfill({ json: { errors: [{ message: 'diagnostic' }] } });
    const books = variables.search === 'Дюна' ? items : [];

    return route.fulfill({
      json: {
        data: { books: { items: books.slice(0, variables.take), totalCount: books.length } },
      },
    });
  });
  await page.goto('/books');
  const input = page.getByRole('searchbox');
  await input.fill('Д');
  await expect(page.getByText('Ищем книги…')).toBeVisible();
  await input.fill('Дюна');
  const show = page.getByRole('button', { name: 'Показать все (6)' });
  await expect(show).toBeVisible();
  release();
  const links = page.getByRole('link', { name: /Герберт/ });
  await expect(links).toHaveCount(4);
  expect(requests.map((r) => r.take)).toEqual([4, 4]);
  await input.press('ArrowDown');
  await expect(links.first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(show).toBeHidden();
  await expect(input).toBeFocused();
  await input.fill('Ошибка');
  await expect(page.getByText('Не удалось загрузить книги. Попробуйте снова.')).toBeVisible();
  await expect(page.getByText('diagnostic')).toHaveCount(0);
  await input.fill('Нет');
  await expect(page.getByText('Нет книг по выбранным фильтрам')).toBeVisible();
  await input.fill('Дюна');
  await show.click();
  await expect(page.getByRole('article')).toHaveCount(6);
  await expect(show).toBeHidden();
  await input.fill('');
  await expect(input).toBeFocused();
  await input.fill('Дюна');
  await links.first().click();
  await expect(page).toHaveURL(/\/book\?bookId=1/);
});

test('my books keep the selected shelf for suggestions and results', async ({ page }) => {
  const requests = [];
  await page.route('**/shelves/layout', (route) =>
    route.fulfill({ json: { shelves: [], order: [] } }),
  );
  await page.route('**/graphql', (route) => {
    const { query, variables } = route.request().postDataJSON();
    requests.push(variables);
    const book = items[0];
    const reading = { id: 'reading', readingFraction: 0.42, book };
    const data = query.includes('libraryBooks(')
      ? { books: { items: [reading], totalCount: 1 } }
      : query.includes('libraryPage(')
        ? { activeBooks: { items: [], totalCount: 0 } }
        : query.includes('WantedSuggestions')
          ? { books: { items: [book], totalCount: 1 } }
          : query.includes('wantedBooks(')
            ? {
                wantedBooks: {
                  items: variables.filter ? [book] : [],
                  totalCount: variables.filter ? 41 : 0,
                },
              }
            : { notifications: { items: [], totalCount: 0 } };

    return route.fulfill({ json: { data } });
  });
  await page.goto('/activeBooks');
  await page.getByTitle('Читаю', { exact: true }).click();
  const input = page.getByRole('searchbox', { name: 'Название книги' });
  await input.fill('Дюна');
  await expect(page.getByText('42%')).toBeVisible();
  expect(requests).toContainEqual(
    expect.objectContaining({ title: 'Дюна', withFullRead: false, take: 4 }),
  );
  await input.press('Escape');
  await page.getByTitle('Буду читать', { exact: true }).click();
  await input.fill('Дюн');
  await page.getByRole('button', { name: 'Показать все (1)' }).click();
  await expect(page.getByRole('heading', { name: 'Дюна 1' })).toBeVisible();
  await page.getByTitle('2', { exact: true }).click();
  await expect.poll(() => requests.filter((r) => r.filter).at(-1)?.skip).toBe(40);
  await input.press('Enter');
  await expect.poll(() => requests.filter((r) => r.filter).at(-1)?.skip).toBe(0);
  expect(requests).toContainEqual(
    expect.objectContaining({ skip: 0, userId: 'me', filter: { title: { contains: 'Дюн' } } }),
  );
});
