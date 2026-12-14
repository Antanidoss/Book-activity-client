import { test, expect } from '@playwright/test';

test('a reader can retry a failed review without losing the draft', async ({ page }) => {
  let saved = false;
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'user', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          notifications: { totalCount: 0, items: [] },
          bookById: [
            {
              id: 'book',
              title: 'A book',
              description: 'A description',
              isDescriptionMachineTranslated: false,
              isActiveBook: true,
              imageDataBase64: '',
              hasOpinion: saved,
              averageRating: 4,
              bookOpinionsCount: 0,
              bookAuthors: [],
              bookCategories: [],
            },
          ],
          bookOpinions: { totalCount: 0, items: [] },
          quotes: { totalCount: 0, items: [] },
        },
      },
    }),
  );
  let requests = 0;
  await page.route('**/bookOpinion/add', (route) => {
    requests++;
    const body = route.request().postDataJSON();
    expect(body.bookId).toBe('book');
    expect(body.description).toBe('A thoughtful review');
    expect([3.5, 4]).toContain(body.grade);
    if (requests === 1) return route.fulfill({ status: 500, json: {} });
    saved = true;

    return route.fulfill({ status: 200, json: { success: true } });
  });
  await page.goto('/book?bookId=book');
  await page.getByRole('button', { name: 'Добавить отзыв' }).last().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder('Описание').fill('A thoughtful review');
  await dialog.locator('.ant-rate-star').nth(3).click();
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Не удалось добавить отзыв. Попробуйте ещё раз.')).toBeVisible();
  await expect(dialog.getByPlaceholder('Описание')).toHaveValue('A thoughtful review');
  await expect(dialog.getByRole('button', { name: 'Сохранить' })).not.toHaveClass(
    /ant-btn-loading/,
  );
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Посмотреть отзыв' }).last()).toBeVisible();
  expect(requests).toBe(2);
});
