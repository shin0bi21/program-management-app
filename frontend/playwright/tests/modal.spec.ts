import { expect, test } from '@playwright/test';

test('overlays submission feedback without resizing the dialog and disables dismissal', async ({ page, mount }) => {
  const component = await mount('Modal/Submitting');
  await component.getByRole('button', { name: 'Open active submission' }).click();
  const dialog = component.getByRole('dialog', { name: 'Active submission' });
  const name = dialog.getByRole('textbox', { name: 'Name' });
  const dialogBox = await dialog.boundingBox();
  const nameBox = await name.boundingBox();
  if (!dialogBox || !nameBox) throw new Error('Dialog geometry is unavailable');

  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Saving...');
  expect(await dialog.boundingBox()).toEqual(dialogBox);
  expect(await name.boundingBox()).toEqual(nameBox);
  await page.keyboard.press('Escape');

  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();
});
