import { expect, test } from '@playwright/test';

test('notification sender and remove action both fit within the viewport', async ({ page }) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/graphql', (route) =>
    route.fulfill({
      json: {
        data: {
          books: { items: [], totalCount: 0 },
          notifications: {
            totalCount: 1,
            items: [
              {
                id: 'n1',
                description: 'Reading update',
                fromUser: { id: 'sender', avatarUrl: null },
              },
            ],
          },
        },
      },
    }),
  );
  await page.goto('/books');
  await page.getByRole('button', { name: 'Уведомления' }).click();
  const sender = page.locator('a[href="/profile?userId=sender"]');
  const remove = page.getByRole('button', { name: 'Удалить уведомление' });
  await expect(sender).toBeVisible();
  await expect(remove).toBeVisible();
  for (const action of [sender, remove]) {
    await expect
      .poll(async () => {
        const bounds = await action.boundingBox();

        return !!bounds && bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize().width;
      })
      .toBe(true);
  }
});

test('recovers a broken sender image from the profile and uses initials without a photo', async ({
  page,
}) => {
  const image =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  const requests = [];
  const items = ['Мария Иванова', 'elena_reads', 'Анна', 'Ольга'].map((name, i) => ({
    id: 'n' + i,
    description: name + ' has subscribed to you',
    fromUser: {
      id: 'user' + i,
      avatarUrl: i === 0 ? null : '/userNotification/user' + i + '/avatar',
    },
  }));
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/userNotification/*/avatar', (route) =>
    route.request().url().includes('user2')
      ? route.fulfill({ contentType: 'image/png', body: Buffer.from(image, 'base64') })
      : route.fulfill({ status: 404 }),
  );
  await page.route('**/graphql', (route) => {
    const { query, variables } = route.request().postDataJSON();
    if (query.includes('userById')) {
      requests.push(variables.userId);
      if (variables.userId === 'user3') return route.abort();

      return route.fulfill({ json: { data: { userById: { avatarDataBase64: image } } } });
    }

    return route.fulfill({
      json: {
        data: {
          books: { items: [], totalCount: 0 },
          notifications: { items, totalCount: items.length },
        },
      },
    });
  });
  await page.goto('/books');
  await page.getByRole('button', { name: 'Уведомления' }).click();
  const avatar = (id) => page.locator('a[href="/profile?userId=user' + id + '"]');
  await expect(avatar(1).locator('img')).toHaveAttribute('src', 'data:image/png;base64,' + image);
  await expect(avatar(2).locator('img')).toHaveAttribute('src', /user2\/avatar$/);
  for (const id of [1, 2]) {
    await expect(avatar(id).locator('img')).toHaveJSProperty('naturalWidth', 1);
  }

  await expect(avatar(0).getByText('МИ', { exact: true })).toBeVisible();
  await expect(avatar(3).getByText('О', { exact: true })).toBeVisible();
  await expect(page.getByText('elena_reads', { exact: true })).toBeVisible();
  await expect(page.getByText('Событие читателя')).toHaveCount(0);
  await expect.poll(() => [...requests].sort()).toEqual(['user1', 'user3']);
});
