import { expect, test } from '@playwright/test';

const reader = { id: 'me', userName: 'Reader', roles: [] };

test.beforeEach(async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: reader } }),
  );
});

const entries = [
  { title: 'Shelf A', timeOfCreation: 1, timeOfUpdate: 6 },
  { title: 'Shelf B', timeOfCreation: 2, timeOfUpdate: 4 },
  { title: 'Shelf C', timeOfCreation: 3, timeOfUpdate: 5 },
];

for (const [label, expected] of [
  ['Сначала новые', ['Shelf C', 'Shelf B', 'Shelf A']],
  ['Сначала старые', ['Shelf A', 'Shelf B', 'Shelf C']],
  ['По дате обновления', ['Shelf A', 'Shelf C', 'Shelf B']],
]) {
  test('active books follow the selected sort order: ' + label, async ({ page }) => {
    await page.route('**/graphql', (route) => {
      const { variables, query } = route.request().postDataJSON();
      if (!query.includes('libraryPage(')) {
        return route.fulfill({ json: { data: { notifications: { items: [], totalCount: 0 } } } });
      }

      expect(['CREATED_ASC', 'CREATED_DESC', 'UPDATED_DESC']).toContain(variables.sort);
      const sorted = [...entries].sort(
        {
          CREATED_ASC: (a, b) => a.timeOfCreation - b.timeOfCreation,
          CREATED_DESC: (a, b) => b.timeOfCreation - a.timeOfCreation,
          UPDATED_DESC: (a, b) => b.timeOfUpdate - a.timeOfUpdate,
        }[variables.sort],
      );
      const items = sorted.map(({ title }) => ({
        id: 'active-' + title.slice(-1),
        readingFraction: 0.4,
        hasFile: true,
        book: {
          id: title.slice(-1),
          title,
          hasOpinion: false,
          coverUrl: null,
          openLibraryCoverId: null,
          averageRating: 0,
        },
      }));

      return route.fulfill({
        json: { data: { activeBooks: { items, totalCount: items.length } } },
      });
    });
    await page.goto('/activeBooks');
    const titles = page.getByRole('heading', { level: 4, name: /^Shelf / });
    await expect(titles).toHaveText(['Shelf A', 'Shelf C', 'Shelf B']);
    const mobile = page.viewportSize().width < 768;
    if (mobile) await page.getByRole('button', { name: 'Фильтры моих книг' }).click();
    const controls = mobile ? page.getByRole('dialog') : page.locator('main');
    await controls.getByRole('combobox', { name: 'Сортировка' }).press('ArrowDown');
    await page.locator('.ant-select-item-option').filter({ hasText: label }).click();
    const filtered = page.waitForResponse(
      (response) =>
        response.url().endsWith('/graphql') &&
        response.request().postDataJSON().variables.title === 'Shelf',
    );
    if (mobile) await controls.getByRole('button', { name: 'Показать книги' }).click();
    const search = page.getByPlaceholder('Введите название книги');
    await search.fill('Shelf');
    await search.press('Enter');
    await filtered;
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(titles).toHaveText(expected);
  });
}

test('profile settings remain available when reading statistics are offline', async ({ page }) => {
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          notifications: { totalCount: 0, items: [] },
          userById: {
            ...reader,
            firstName: '',
            lastName: '',
            avatarDataBase64: null,
            description: '',
            favoriteCategories: [],
            subscribersCount: 0,
            subscriptionsCount: 0,
            isSubscribed: false,
          },
          categories: { totalCount: 0, items: [] },
        },
      },
    }),
  );
  await page.route('**/api/stories', (route) => route.fulfill({ json: [] }));
  await page.route('**/user/external', (route) => route.fulfill({ json: [] }));
  await page.route('**/user/external/linkable', (route) => route.fulfill({ json: [] }));
  await page.route('**/user/telegram/settings', (route) =>
    route.fulfill({
      json: { linked: false, notifications: false, reminders: false, weekly: false },
    }),
  );
  let statisticsOffline = false;
  await page.route('**/activeBookStatistic/getActiveBooksStatic**', (route) =>
    statisticsOffline
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: { books: [], readingProgressCalendar: [] } }),
  );
  const account = page.getByRole('tab', { name: 'Аккаунт' });
  const signOut = page.getByRole('button', { name: 'Выйти на всех устройствах' });
  await page.goto('/settings');
  await expect(page.getByLabel('Псевдоним')).toHaveValue(reader.userName);
  await account.click();
  await expect(signOut).toBeEnabled();
  statisticsOffline = true;
  await page.reload();
  await expect(page.getByLabel('Псевдоним')).toHaveValue(reader.userName);
  await account.press('Enter');
  await expect(account).toHaveAttribute('aria-selected', 'true');
  await expect(signOut).toBeEnabled();
});
