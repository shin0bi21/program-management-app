import { expect, test } from '@playwright/test';

const sessionStory = 'pages/Programming/Sessions/components/SessionCalendar/SessionItem/SessionItem';

test('offers Edit and Delete for a session and invokes Edit', async ({ page, mount }) => {
  const component = await mount(`${sessionStory}/InteractiveSessionItem`);
  const item = component.getByRole('button', { name: /Communication.*Open actions/ });
  await item.click();

  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveText(['Edit', 'Delete']);
  await menu.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await expect(component.getByTestId('session-action')).toHaveValue('edit');
});

test('keeps actions below the session when selecting it changes the overview height', async ({ page, mount }) => {
  const component = await mount(`${sessionStory}/SelectingSessionItem`);
  const item = component.getByRole('button', { name: /Communication.*Open actions/ });
  const summaryBefore = await item.evaluate(element => {
    const item = element.getBoundingClientRect();
    const summary = element.querySelector('.summary')!.getBoundingClientRect();
    return { left: summary.left - item.left, top: summary.top - item.top, width: item.width, height: item.height };
  });
  await item.click();

  expect(await item.evaluate(element => {
    const item = element.getBoundingClientRect();
    const summary = element.querySelector('.summary')!.getBoundingClientRect();
    return { left: summary.left - item.left, top: summary.top - item.top, width: item.width, height: item.height };
  })).toEqual(summaryBefore);
  await expect(item).toHaveCSS('border-top-width', '1px');

  const menu = page.locator('.calendar-item-menu');
  await expect(menu).toBeVisible();
  await expect.poll(async () => {
    const anchor = await item.boundingBox();
    const bounds = await menu.boundingBox();
    return anchor && bounds ? Math.abs(bounds.y - (anchor.y + anchor.height + 4)) : Infinity;
  }).toBeLessThanOrEqual(1);
});
