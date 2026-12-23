import { expect } from '@playwright/test';

export async function expectRoundedSelection(group, name) {
  const selected = group.locator('.ant-segmented-item-selected');
  await expect(selected).toHaveText(name);
  for (const part of [group, selected]) {
    const { radius, height } = await part.evaluate((el) => ({
      radius: parseFloat(getComputedStyle(el).borderRadius),
      height: el.offsetHeight,
    }));
    expect(radius).toBeGreaterThanOrEqual(height / 2);
  }
}
