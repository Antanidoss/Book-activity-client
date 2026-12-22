import { test, expect } from '@playwright/test';

const user = { id: 'reader', userName: 'Reader', roles: [] };
const book = {
  id: 'book',
  title: 'North Light',
  bookAuthors: [],
  imageDataBase64: null,
  openLibraryCoverId: null,
  isActiveBook: false,
  averageRating: 0,
  bookOpinionsCount: 0,
};

async function mockLibrary(page, registrationSession, items) {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { ...user, registrationSession } } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          libraryPicks: items.length ? [{ kind: 'RECENT', items }] : [],
          userById: { ...user, description: '', favoriteCategories: [] },
          categories: { items: [], totalCount: 0 },
          notifications: { items: [], totalCount: 0 },
        },
      },
    }),
  );
}

test('new readers can walk the library once and go back without adding a book', async ({
  page,
}) => {
  const owned = [1, 2, 3].map((id) => ({ ...book, id: String(id), isActiveBook: true }));
  await mockLibrary(page, true, [...owned, book]);
  await page.goto('/books');
  const dialog = page.getByRole('dialog', { name: 'Знакомство с Book Activity' });
  const next = dialog.getByRole('button', { name: 'Далее' });
  await expect(dialog.getByText('Найдите первую книгу')).toBeVisible();
  await expect(next).toBeFocused();
  const targets = [
    '[data-tour="search"] > :first-child',
    '[data-tour="add"]',
    '[data-tour-nav="/activeBooks"]',
    '[data-tour-nav="/feed"]',
  ];
  for (const [i, selector] of targets.entries()) {
    await expect(dialog.getByText(`Шаг ${i + 1} из 4`)).toBeVisible();
    const card = dialog.locator('section');
    await expect(card).toBeInViewport({ ratio: 1 });
    const target = page.locator(selector).first();
    await expect(target).toBeInViewport({ ratio: 1 });
    const box = await target.boundingBox();
    const panel = await card.boundingBox();
    expect(
      panel.x >= box.x + box.width ||
        panel.y >= box.y + box.height ||
        panel.y + panel.height <= box.y,
    ).toBeTruthy();
    if (i === 1) {
      await dialog.getByRole('button', { name: 'Назад' }).click();
      await expect(dialog.getByText('Шаг 1 из 4')).toBeVisible();
      await next.click();
    }

    if (i < 3) await next.click();
  }

  await dialog.getByRole('button', { name: 'Готово' }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(book.title).first()).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test('existing readers can replay from settings and skip without a book to add', async ({
  page,
}) => {
  await mockLibrary(page, false, []);
  const dialog = page.getByRole('dialog', { name: 'Знакомство с Book Activity' });
  await page.goto('/books');
  await expect(page.getByText('Книг пока нет')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Пройти знакомство с сайтом' }).click();
  await expect(dialog.getByText('Шаг 1 из 3')).toBeVisible();
  await dialog.getByRole('button', { name: 'Далее' }).click();
  await expect(dialog.getByRole('heading', { name: 'Мои книги' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Пройти знакомство с сайтом' }).click();
  await dialog.getByRole('button', { name: 'Пропустить' }).click();
  await expect(dialog).toHaveCount(0);
});

test('registration survives a return to another page and works on a short screen', async ({
  page,
}) => {
  const items = Array.from({ length: 9 }, (_, i) => ({ ...book, id: String(i) }));
  await mockLibrary(page, true, items);
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: 'Пройти знакомство с сайтом' })).toBeVisible();
  await mockLibrary(page, false, items);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/books');
  const dialog = page.getByRole('dialog', { name: 'Знакомство с Book Activity' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText('Добавьте книгу')).toBeVisible();
  const panel = dialog.locator('section');
  await expect(panel).toBeInViewport({ ratio: 1 });
  const add = page.locator('[data-tour="add"]').first();
  await expect(add).toBeInViewport({ ratio: 1 });
  const rect = await add.boundingBox();
  const box = await panel.boundingBox();
  expect(box.y + box.height <= rect.y || box.y >= rect.y + rect.height).toBeTruthy();
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.getByText('Шаг 1 из 4')).toBeVisible();
});

test('email signup opens the tour even if browser storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage disabled', 'SecurityError');
      },
    });
  });
  await mockLibrary(page, false, [book]);
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/user/email/registration', (route) => route.fulfill({ status: 204 }));
  await page.route('**/user/add', (route) => route.fulfill({ status: 204 }));
  await page.route('**/user/authentication', (route) =>
    route.fulfill({
      json: { success: true, result: { userId: user.id, userName: user.userName, roles: [] } },
    }),
  );
  await page.goto('/registration');
  await page.getByLabel('Псевдоним').fill(user.userName);
  await page.getByLabel('Электронная почта').fill('reader@example.com');
  await page.getByLabel('Пароль', { exact: true }).fill('Reader-password123');
  await page.getByRole('button', { name: 'Получить код' }).click();
  await page.getByLabel('Код подтверждения').fill('123456');
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(page.getByRole('dialog', { name: 'Знакомство с Book Activity' })).toBeVisible();
});
