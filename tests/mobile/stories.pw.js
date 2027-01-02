import { test, expect } from '@playwright/test';

test('guests can finish a story in the feed without posting events', async ({ page }) => {
  const story = { id: '1', title: 'Обновление', theme: 0, seen: false };
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/api/feed/guest**', (route) => route.fulfill({ json: [] }));
  const second = { ...story, id: '2', title: 'Цитаты' };
  await page.route('**/api/stories', (route) => route.fulfill({ json: [story, second] }));
  await page.route('**/api/stories/1', (route) =>
    route.fulfill({ json: { ...story, target: 4, slides: [{ title: 'Новости', text: 'Текст' }] } }),
  );
  await page.route('**/api/stories/2', (route) =>
    route.fulfill({
      json: { ...second, target: 0, slides: [{ title: 'Отрывок', text: 'Текст' }] },
    }),
  );
  const events = [];
  await page.route('**/api/stories/*/events', (route) => {
    events.push(route.request().postData());

    return route.fulfill({ status: 401 });
  });
  await page.goto('/feed');
  await expect(page.getByRole('button', { name: /Что нового.*2 новые истории/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Лента', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Новая история — Обновление' }).click();
  await expect(page.getByRole('heading', { name: 'Новости' })).toBeVisible();
  await page.getByRole('button', { name: 'Следующая история' }).click();
  await expect(page.getByRole('heading', { name: 'Отрывок' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Следующая история' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Обновление', exact: true }).click();
  await page.getByRole('button', { name: 'В ленту' }).click();
  await expect(page.getByRole('button', { name: 'Обновление', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/feed$/);
  expect(events).toEqual([]);
});

test('story covers scroll inside the feed and a completed story stays read after reopening', async ({
  page,
}) => {
  const stories = ['ДНК читателя', 'Цели чтения', 'Ночная тема', 'Любимые цитаты'].map(
    (title, theme) => ({ title, theme, id: String(theme), seen: theme !== 0 }),
  );
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/api/reader/timer', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/feed/memory', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/feed/list**', (route) => route.fulfill({ json: { items: [] } }));
  await page.route('**/api/stories', (route) => route.fulfill({ json: stories }));
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/stories/0', async (route) => {
    await pending;
    await route.fulfill({
      json: {
        ...stories[0],
        target: 0,
        slides: [
          { title: 'Всё о книгах', text: 'Откройте профиль' },
          { title: 'Ваши оценки', text: 'Оцените книги' },
        ],
      },
    });
  });
  await page.route('**/api/stories/0/events', (route) => {
    if (route.request().postDataJSON().event === 'complete') stories[0].seen = true;

    return route.fulfill({ status: 204 });
  });
  await page.goto('/feed');
  const cover = page.getByRole('button', { name: 'Новая история — ДНК читателя' });
  await expect(cover).toBeVisible();
  await expect(page.getByLabel('Есть новые истории').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await cover.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Загрузка истории')).toBeVisible();
  const height = () => dialog.evaluate((node) => node.clientHeight);
  const loadingHeight = await height();
  expect(loadingHeight).toBeGreaterThan(400);
  release();
  await expect(page.getByRole('heading', { name: 'Всё о книгах' })).toBeVisible();
  expect(await height()).toBe(loadingHeight);
  await expect
    .poll(() =>
      dialog
        .locator('img:not([src="/favicon.svg"])')
        .evaluate((image) =>
          Math.abs(image.clientWidth - image.closest('[role="dialog"]').clientWidth),
        ),
    )
    .toBeLessThan(2);
  await dialog.getByLabel('Листать вперёд').click();
  await expect(dialog.getByText('Ваши оценки')).toBeVisible();
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await dialog.getByLabel('Листать назад').click();
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await page.getByRole('button', { name: 'Дальше' }).click();
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByLabel('Есть новые истории')).toHaveCount(0);
  await page.reload();
  const updates = page.getByRole('button', { name: /Что нового.*Просмотрено/ });
  await expect(updates).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: 'ДНК читателя', exact: true })).toBeHidden();
  await updates.click();
  await expect(page.getByRole('button', { name: 'ДНК читателя', exact: true })).toBeVisible();
  await expect(page.getByLabel('Есть новые истории')).toHaveCount(0);
});
