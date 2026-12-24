import { expect, test } from '@playwright/test';

test('the shelf offers to read a file uploaded in another tab after the shelf refreshes', async ({
  page,
}) => {
  let hasFile = false;
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: { id: 'me', userName: 'Reader', roles: [] } } }),
  );
  await page.route('**/api/reader/active-1/position', (route) =>
    hasFile
      ? route.fulfill({
          json: {
            version: 'v1',
            fileName: 'travel.pdf',
            position: 'page:7',
            positionVersion: 'p1',
          },
        })
      : route.fulfill({ status: 404 }),
  );
  await page.route('**/graphql', (route) => {
    const { query } = route.request().postDataJSON();
    const data = query.includes('libraryBooks(')
      ? {
          activeBooks: {
            totalCount: 1,
            items: [
              {
                id: 'active-1',
                readingFraction: hasFile ? 0.7 : 0.4,
                book: {
                  id: 'b1',
                  title: 'Travels',
                  hasOpinion: false,
                  imageDataBase64: null,
                  openLibraryCoverId: null,
                  averageRating: 0,
                },
              },
            ],
          },
        }
      : { notifications: { items: [], totalCount: 0 } };

    return route.fulfill({ json: { data } });
  });
  await page.goto('/activeBooks');
  await expect(page.getByRole('button', { name: 'Добавить файл книги' })).toBeVisible();
  await expect(page.getByText('40%', { exact: true })).toBeVisible();
  hasFile = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('70%', { exact: true })).toBeVisible();
  const read = page.getByRole('link', { name: 'Читать', exact: true });
  await expect(read).toHaveAttribute('href', '/reader/active-1');
  await read.click();
  await expect(page).toHaveURL('/reader/active-1');
  await page.goBack();
  await expect(read).toBeVisible();
});
