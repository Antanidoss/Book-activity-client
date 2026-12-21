import { expect, test } from '@playwright/test';
import { mockBookDna } from './dna.js';

for (const action of ['wanted', 'wanted-retry', 'read']) {
  test(`registration resumes the selected ${action} action on the same book`, async ({ page }) => {
    let signedIn = false;
    let registered = false;
    let saves = 0;
    let attempts = 0;
    const wantsBook = action !== 'read';
    const reader = { userName: 'NewReader', roles: [], avatarImage: null };
    await mockBookDna(page);
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({
        json: { success: true, result: signedIn ? { ...reader, id: 'user' } : null },
      }),
    );
    await page.route('**/user/external', (route) => route.fulfill({ json: [] }));
    await page.route('**/user/email/registration', (route) => route.fulfill({ status: 204 }));
    await page.route('**/user/add', (route) => {
      expect(route.request().postData()).toContain('012345');
      registered = true;

      return route.fulfill({ status: 204 });
    });
    await page.route('**/user/authentication', (route) => {
      expect(registered).toBe(true);
      expect(route.request().postDataJSON().rememberMe).toBe(false);
      signedIn = true;

      return route.fulfill({ json: { success: true, result: { ...reader, userId: 'user' } } });
    });
    await page.route('**/graphql', (route) =>
      route.fulfill({
        json: {
          data: {
            notifications: { totalCount: 0, items: [] },
            bookById: [
              {
                id: 'book',
                title: 'Chosen book',
                isWanted: saves > 0,
                isActiveBook: false,
                bookAuthors: [],
                bookCategories: [],
                bookOpinionsCount: 0,
                hasOpinion: false,
                description: '',
                averageRating: 0,
                imageDataBase64: '',
              },
            ],
            quotes: { totalCount: 0, items: [] },
            bookOpinions: { totalCount: 0, items: [] },
          },
        },
      }),
    );
    await page.route('**/user/wanted-books/book', (route) => {
      expect(signedIn).toBe(true);
      expect(route.request().postDataJSON()).toBe(true);
      attempts++;
      if (action === 'wanted-retry' && attempts === 1) return route.abort();
      saves++;

      return route.fulfill({ status: 204 });
    });
    await page.goto('/book?bookId=book');
    await page
      .getByRole('button', {
        name: wantsBook ? 'Добавить в «Буду читать»' : 'Войдите, чтобы добавить',
      })
      .click();
    await page.getByRole('link', { name: 'Создать аккаунт' }).click();
    await page.getByLabel('Псевдоним').fill('NewReader');
    await page.locator('input[type=email]').fill('reader@example.test');
    await page.locator('input[type=password]').fill('ReadingAccount123');
    await page.getByRole('button', { name: 'Получить код' }).click();
    await page.getByLabel('Код подтверждения').fill('012345');
    await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
    if (action === 'wanted-retry') {
      await expect.poll(() => attempts).toBe(1);
      await page.reload();
    }

    await expect(page).toHaveURL(/\/book\?bookId=book$/);
    if (wantsBook) {
      await expect(page.getByRole('button', { name: 'Убрать из «Буду читать»' })).toBeVisible();
    } else {
      await expect(page.getByRole('radio', { name: 'Читаю на бумаге' })).toBeChecked();
      await expect(page.getByLabel('Всего страниц')).toBeVisible();
    }

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Chosen book' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(saves).toBe(wantsBook ? 1 : 0);
  });
}
