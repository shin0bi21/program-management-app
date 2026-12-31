import { expect, test } from '@playwright/test';

test('wraps long labels and keeps the list keyboard accessible', async ({ page, mount }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const component = await mount('Checklist/LongLabels');
  const checklist = component.getByRole('group', { name: 'People' }).locator('.checklist-items');
  const first = checklist.getByRole('checkbox').first();
  const last = checklist.getByRole('checkbox').last();

  await expect(checklist).toHaveCSS('max-height', '400px');
  const geometry = await checklist.evaluate(element => ({
    height: element.getBoundingClientRect().height,
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(geometry.height).toBeLessThanOrEqual(400);
  expect(geometry.scrollHeight).toBeGreaterThan(geometry.clientHeight);
  expect(geometry.scrollWidth).toBe(geometry.clientWidth);

  await first.focus();
  await expect(first.locator('..')).toHaveCSS('outline-style', 'solid');
  await expect(first.locator('..')).toHaveCSS('outline-offset', '-2px');
  await page.keyboard.press('Space');
  await expect(first).toBeChecked();

  for (let index = 1; index < 20; index += 1) await page.keyboard.press('Tab');
  await expect(last).toBeFocused();
  const listBox = await checklist.boundingBox();
  const lastBox = await last.boundingBox();
  expect(lastBox!.y).toBeGreaterThanOrEqual(listBox!.y);
  expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(listBox!.y + listBox!.height);
  await page.keyboard.press('Space');
  await expect(last).toBeChecked();
});

test('fits a smaller container while retaining a separate search field', async ({ mount }) => {
  const component = await mount('Checklist/SearchableDynamic', { containerHeight: 220 });
  const checklist = component.getByRole('group', { name: 'People' });
  const items = checklist.locator('.checklist-items');

  expect((await checklist.boundingBox())!.height).toBeLessThanOrEqual(220);
  expect(await items.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  await expect(checklist.getByRole('textbox', { name: 'Search People' })).toBeVisible();
});

test('reveals batches while scrolling and keeps search visible', async ({ page, mount }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const component = await mount('Checklist/SearchableDynamic');
  const items = component.locator('.checklist-items');
  const search = component.getByRole('textbox', { name: 'Search People' });
  await expect(component.getByRole('checkbox')).toHaveCount(25);
  const searchTop = (await search.boundingBox())!.y;

  await items.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(component.getByRole('checkbox')).toHaveCount(50);
  await items.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(component.getByRole('checkbox')).toHaveCount(63);
  expect((await search.boundingBox())!.y).toBe(searchTop);

  await search.fill('PERSON 63');
  await expect(component.getByRole('checkbox')).toHaveCount(1);
  await component.getByRole('checkbox', { name: 'Person 63' }).check();
  await search.focus();
  await component.getByRole('button', { name: 'Clear search' }).click();
  await expect(component.getByRole('checkbox')).toHaveCount(25);
  expect(await items.evaluate(element => element.scrollTop)).toBe(0);

  await search.fill('Person 63');
  await expect(component.getByRole('checkbox', { name: 'Person 63' })).toBeChecked();
});

test('reaches later batches using only the keyboard', async ({ page, mount }) => {
  const component = await mount('Checklist/SearchableDynamic');
  await component.getByRole('checkbox', { name: 'Person 1', exact: true }).focus();

  for (let index = 1; index < 63; index += 1) await page.keyboard.press('Tab');
  const last = component.getByRole('checkbox', { name: 'Person 63' });
  await expect(last).toBeFocused();
  await page.keyboard.press('Space');
  await expect(last).toBeChecked();
});
