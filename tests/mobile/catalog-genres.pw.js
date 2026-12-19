import { expect, test } from '@playwright/test';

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
