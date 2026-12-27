import { test, expect } from '@playwright/test';
import { mockBookDna } from './dna.js';

test.beforeEach(async ({ page }) => {
  await mockBookDna(page);
});

async function expectReviewAction(page, name) {
  const reviews = page.locator('#reviews');
  await reviews.scrollIntoViewIfNeeded();
  const action = reviews.getByRole('button', { name });
  await expect(action).toBeVisible();
  const heading = reviews.getByRole('heading', { name: 'Отзывы' });
  const title = await heading.boundingBox();
  const button = await action.boundingBox();
  const row = await heading.locator('..').boundingBox();
  expect(title.height).toBeLessThanOrEqual(button.height);
  expect(button.x).toBeGreaterThan(title.x + title.width);
  expect(button.y + button.height / 2).toBeCloseTo(title.y + title.height / 2, 0);
  expect(button.x + button.width).toBeCloseTo(row.x + row.width, 0);

  return action;
}

test('a reader can retry a failed review without losing the draft', async ({ page, isMobile }) => {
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
              coverUrl: null,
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
  const add = await expectReviewAction(page, 'Добавить отзыв');
  await add.click();
  const dialog = page.getByRole('dialog');
  const description = dialog.getByPlaceholder('Описание');
  await expect(description).toHaveCSS('font-size', isMobile ? '16px' : '14px');
  if (isMobile) {
    const scale = await page.evaluate(() => visualViewport.scale);
    await description.tap();
    await expect(description).toBeFocused();
    expect(await page.evaluate(() => visualViewport.scale)).toBe(scale);
  }

  await description.fill('A thoughtful review');
  const grade = dialog.getByRole('slider', { name: 'Оценка' });
  await description.press('Tab');
  await expect(grade).toBeFocused();
  await grade.press('ArrowRight');
  await expect(grade).toHaveAttribute('aria-valuetext', '0,5 из 5');
  await grade.press('ArrowRight');
  await expect(grade).toHaveAttribute('aria-valuetext', '1 из 5');
  await grade.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Сохранить' })).toBeFocused();
  await dialog.locator('.ant-rate-star').nth(3).click();
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Не удалось добавить отзыв. Попробуйте ещё раз.')).toBeVisible();
  await expect(description).toHaveValue('A thoughtful review');
  await expect(dialog.getByRole('button', { name: 'Сохранить' })).not.toHaveClass(
    /ant-btn-loading/,
  );
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Посмотреть отзыв' }).last()).toBeVisible();
  expect(requests).toBe(2);
});

test('reopening a reader’s review shows votes received since the previous visit', async ({
  page,
}) => {
  let likes = 1;
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({
      json: { success: true, result: { id: 'user', userName: 'Reader', roles: [] } },
    }),
  );
  await page.route('**/graphql', (route) => {
    const ownReview = route.request().postDataJSON().variables?.userId === 'user';
    const review = {
      __typename: 'BookOpinion',
      bookId: 'book',
      likesCount: likes,
      dislikesCount: 0,
      grade: 4,
      description: 'An interesting book',
      user: { __typename: 'User', id: 'user' },
    };

    return route.fulfill({
      json: {
        data: {
          bookById: [
            {
              __typename: 'Book',
              id: 'book',
              title: 'Solaris',
              description: '',
              isbn: null,
              isWanted: false,
              isActiveBook: true,
              coverUrl: null,
              openLibraryCoverId: null,
              isDescriptionMachineTranslated: false,
              hasOpinion: true,
              averageRating: 4,
              bookOpinionsCount: 1,
              bookAuthors: [],
              bookCategories: [],
            },
          ],
          notifications: { totalCount: 0, items: [] },
          quotes: { totalCount: 0, items: [] },
          bookOpinions: {
            __typename: 'BookOpinionsCollectionSegment',
            totalCount: ownReview ? 1 : 0,
            items: ownReview ? [review] : [],
          },
        },
      },
    });
  });
  await page.goto('/book?bookId=book');
  const open = await expectReviewAction(page, 'Посмотреть отзыв');
  const padding = page.viewportSize().width <= 580 ? 16 : 24;
  for (const name of ['Отзывы', 'Цитаты']) {
    const heading = page.getByRole('heading', { name, exact: true });
    await expect.soft(heading.locator('..')).toHaveCSS('border-bottom-width', '1px');
    const inset = await heading.evaluate((el) => {
      const card = el.closest('.page-card');
      const bounds = card.getBoundingClientRect();
      const title = el.getBoundingClientRect();

      return {
        left: title.left - bounds.left - card.clientLeft,
        top: title.top - bounds.top - card.clientTop,
      };
    });
    expect.soft(inset.left, name).toBeCloseTo(padding, 0);
    expect.soft(Math.abs(inset.top - padding), name).toBeLessThanOrEqual(2);
  }

  const dialog = page.getByRole('dialog');
  await open.click();
  await expect(dialog.getByRole('button', { name: /^like 1$/i })).toBeVisible();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(dialog).toBeHidden();
  likes = 2;
  await open.click();
  await expect(dialog.getByRole('button', { name: /^like 2$/i })).toBeVisible();
  await dialog.getByRole('button', { name: 'Действия с отзывом' }).click();
  await page.getByRole('menuitem', { name: 'Редактировать' }).click();
  const editor = page.getByRole('dialog', { name: 'Редактировать отзыв' });
  const grade = editor.getByRole('slider', { name: 'Оценка' });
  await expect(grade).toHaveAttribute('aria-valuenow', '4');
  await grade.press('ArrowUp');
  await expect(grade).toHaveAttribute('aria-valuetext', '4,5 из 5');
  await grade.press('Home');
  await expect(grade).toHaveAttribute('aria-valuenow', '0');
  await editor.getByRole('button', { name: 'Отмена' }).click();
});
