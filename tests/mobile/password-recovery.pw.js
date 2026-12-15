import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.route('**/user/external', (route) => route.fulfill({ json: [] }));
});

test('reader requests an email from sign-in and can retry after delivery is unavailable', async ({
  page,
}) => {
  let attempts = 0;
  await page.route('**/user/password/forgot', (route) => {
    expect(route.request().postDataJSON()).toEqual({ email: 'reader@example.test' });
    attempts++;

    return route.fulfill({ status: attempts === 1 ? 503 : 204 });
  });
  await page.goto('/login');
  await page.getByRole('link', { name: 'Забыли пароль?' }).click();
  await expect(page.getByRole('heading', { name: 'Восстановление пароля' })).toBeVisible();
  await page.locator('input[type=email]').fill('reader@example.test');
  const send = page.getByRole('button', { name: 'Отправить ссылку' });
  await send.click();
  await expect.poll(() => attempts).toBe(1);
  await send.click();
  await expect(page.getByRole('status')).toContainText(
    'Если на эту почту зарегистрирован читатель',
  );
  await page.getByRole('button', { name: 'Указать другую почту' }).click();
  await expect(page.locator('input[type=email]')).toHaveValue('');
});

test('reader opens the email link, confirms the password and returns to sign-in', async ({
  page,
}) => {
  const requests = [];
  let sessionChecks = 0;
  await page.route('**/user/getCurrentUser', (route) => {
    sessionChecks++;

    return route.fulfill({ json: { success: true, result: null } });
  });
  await page.route('**/user/password/reset', (route) => {
    requests.push(route.request().postDataJSON());

    return route.fulfill({ status: 204 });
  });
  await page.goto('/reset-password#userId=reader&token=a%2Bb%2F%3D');
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel('Новый пароль', { exact: true }).fill('example-password');
  await page.getByLabel('Повторите новый пароль').fill('different-password');
  await page.getByRole('button', { name: 'Сохранить пароль' }).click();
  await expect(page.getByText('Пароли должны совпадать.')).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.getByLabel('Повторите новый пароль').fill('example-password');
  await page.getByRole('button', { name: 'Сохранить пароль' }).click();
  await expect(page.getByRole('status')).toContainText('Пароль изменён');
  expect(sessionChecks).toBeGreaterThanOrEqual(2);
  expect(requests).toEqual([{ userId: 'reader', token: 'a+b/=', password: 'example-password' }]);
  await page.getByRole('link', { name: 'Вернуться ко входу' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('expired and incomplete links let the reader request another message', async ({ page }) => {
  await page.route('**/user/password/reset', (route) =>
    route.fulfill({ status: 400, json: { errorCode: 1008 } }),
  );
  await page.goto('/reset-password#userId=reader&token=expired');
  await page.getByLabel('Новый пароль', { exact: true }).fill('example-password');
  await page.getByLabel('Повторите новый пароль').fill('example-password');
  await page.getByRole('button', { name: 'Сохранить пароль' }).click();
  await expect(page.getByRole('link', { name: 'Запросить новую ссылку' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Новый пароль', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Запросить новую ссылку' }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
});
