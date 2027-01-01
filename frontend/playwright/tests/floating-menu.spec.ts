import { expect, test } from '@playwright/test';

test('flips and clamps the panel inside the viewport', async ({ page, mount }) => {
  const component = await mount('FloatingMenu/EdgeCollision');
  const trigger = component.getByRole('button', { name: 'Edge actions' });
  await trigger.click();

  const menuBox = await page.getByRole('menu').boundingBox();
  const triggerBox = await trigger.boundingBox();
  const viewport = page.viewportSize();
  if (!menuBox || !triggerBox || !viewport) throw new Error('Floating menu geometry is unavailable');

  expect(menuBox.x).toBeGreaterThanOrEqual(0);
  expect(menuBox.y).toBeGreaterThanOrEqual(0);
  expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(viewport.width);
  expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(viewport.height);
  expect(menuBox.y).toBeLessThan(triggerBox.y);
});

test('repositions when open menu content changes size', async ({ page, mount }) => {
  const component = await mount('FloatingMenu/ResizeAware');
  await component.getByRole('button', { name: 'Resize-aware actions' }).click();
  const menu = page.getByRole('menu');
  const initialBox = await menu.boundingBox();
  if (!initialBox) throw new Error('Floating menu geometry is unavailable');

  await page.getByRole('menuitem', { name: 'Show more' }).click();
  await expect(page.getByRole('menuitem', { name: 'Extra action 6' })).toBeVisible();
  await expect.poll(async () => (await menu.boundingBox())?.y).toBeLessThan(initialBox.y);
});
