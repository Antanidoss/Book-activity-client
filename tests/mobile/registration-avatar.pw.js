import { expect, test } from '@playwright/test';

test('registration keeps the send-code button separate from the avatar and its preview', async ({
  page,
}) => {
  await page.route('**/user/getCurrentUser', (route) =>
    route.fulfill({ json: { success: true, result: null } }),
  );
  await page.goto('/registration');

  const submit = page.getByRole('button', { name: 'Получить код' });
  const expectGapBelow = async (element) => {
    await expect(element).toBeVisible();
    const [avatar, button] = await Promise.all([element.boundingBox(), submit.boundingBox()]);
    expect(button.y - (avatar.y + avatar.height)).toBeGreaterThanOrEqual(16);
  };

  await expectGapBelow(page.getByRole('button', { name: 'Загрузить аватар', exact: true }));
  await page.locator('input[type=file]').setInputFiles('public/achievements/adventure-5.webp');
  await page.getByRole('button', { name: 'Применить' }).click();
  await expectGapBelow(page.getByAltText('Предпросмотр загруженного изображения'));
});
