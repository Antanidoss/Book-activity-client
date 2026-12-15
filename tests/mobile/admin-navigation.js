export async function selectAdminSection(page, name) {
  if (page.viewportSize().width < 768) {
    await page.getByRole('button', { name: 'Разделы админки' }).click();
  }

  const item = page
    .getByRole('navigation', { name: 'Разделы админки' })
    .getByRole('menuitem', { name, exact: true });
  await item.focus();
  await item.press('Enter');
}
