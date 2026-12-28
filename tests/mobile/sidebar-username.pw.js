import { test, expect } from '@playwright/test';

for (const [username, truncated] of [
  ['Reader', false],
  ['user_0123456789abcdef0123456789abcdef', true],
]) {
  test(`sidebar fits ${truncated ? 'a long' : 'a short'} username`, async ({ page }) => {
    await page.route('**/user/getCurrentUser', (route) =>
      route.fulfill({
        json: { success: true, result: { id: 'me', userName: username, roles: [] } },
      }),
    );
    await page.route('**/api/diary/time-zone', (route) => route.fulfill({ status: 204 }));
    await page.route('**/api/reader/timer', (route) => route.fulfill({ status: 204 }));
    await page.route('**/graphql', (route) =>
      route.fulfill({
        json: {
          data: {
            books: { items: [], totalCount: 0 },
            libraryPicks: [],
            notifications: { items: [], totalCount: 0 },
          },
        },
      }),
    );
    await page.goto('/books');
    if (page.viewportSize().width < 992) {
      await page.getByRole('button', { name: 'Открыть меню навигации' }).tap();
    }

    const card = page.getByRole('link', { name: `Открыть профиль: ${username}` });
    const name = card.getByText(username, { exact: true });
    await expect(name).toBeVisible();
    await expect(name).toHaveAttribute('title', username);
    const layout = await name.evaluate((element) => {
      const cardBounds = element.closest('a').getBoundingClientRect();
      const nameBounds = element.getBoundingClientRect();

      return {
        overflow: element.scrollWidth > element.clientWidth,
        ellipsis: getComputedStyle(element).textOverflow,
        inside: nameBounds.left >= cardBounds.left && nameBounds.right <= cardBounds.right,
      };
    });
    expect(layout.ellipsis).toBe('ellipsis');
    expect(layout.overflow).toBe(truncated);
    expect(layout.inside).toBe(true);
  });
}
