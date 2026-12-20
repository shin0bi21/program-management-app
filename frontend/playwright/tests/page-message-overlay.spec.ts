import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`inline warning actions stay usable at ${width}px`, async ({ page, mount }) => {
    await page.setViewportSize({ width, height: 720 });
    const component = await mount('MessageOverlay/PageMessagesStory');
    const message = component.getByRole('status');
    await expect(message).toContainText('This table’s data is out of order.');

    const bounds = await message.boundingBox();
    if (!bounds) throw new Error('Message geometry unavailable');
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);

    const refresh = message.getByRole('button', { name: 'Refresh' });
    await refresh.click();
    await expect(refresh).toBeDisabled();
    await message.getByRole('button', { name: 'Dismiss page messages' }).click();
    await expect(message).toHaveCount(0);
  });
}
