import { expect, test } from '@playwright/test';

test('keeps its height while loading', async ({ mount }) => {
  const component = await mount('Dashboard/Loading');
  const dashboard = component.locator('.dashboard');
  await expect(dashboard.getByText('20')).toBeVisible();
  const height = await dashboard.evaluate(element => getComputedStyle(element).height);

  await component.getByRole('button', { name: 'Toggle loading' }).click();
  await expect(component.getByRole('status')).toHaveText('Loading notes…');
  await expect(dashboard).toHaveCSS('height', height);
});

test('keeps every value and action inside a narrow card', async ({ mount }) => {
  const component = await mount('Dashboard/NarrowCard');
  const dashboard = component.locator('.dashboard');
  await expect(dashboard.locator('dd').first()).toBeVisible();
  expect(await dashboard.evaluate(element => (
    element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth
  ))).toBe(true);
});
