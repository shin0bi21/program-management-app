import { expect, test } from '@playwright/test';

for (const width of [1280, 390]) {
  test(`searchable select handles portalled focus, navigation, selection and cancellation at ${width}px`, async ({ page, mount }) => {
    await page.setViewportSize({ width, height: 800 });
    const component = await mount('FloatingSelect/Searchable');
    const select = component.getByRole('combobox', { name: 'Timezone', exact: true });
    await select.focus();
    await page.keyboard.press('ArrowDown');
    await expect(select).toBeFocused();
    await expect(select).toHaveAttribute('aria-expanded', 'true');
    await expect(component.getByRole('dialog')).toHaveCount(0);

    await select.fill('TIMEZONE 8');
    await expect(page.getByRole('option')).toHaveCount(2);
    await expect(component.getByLabel('Selected value')).toHaveText('0');
    await page.keyboard.press('ArrowDown');
    await expect(select).toBeFocused();
    const activeId = await select.getAttribute('aria-activedescendant');
    await expect(page.getByRole('option', { name: 'Timezone 80', exact: true })).toHaveAttribute('id', activeId!);
    await page.keyboard.press('Enter');
    await expect(select).toHaveValue('Timezone 80');
    await expect(select).toBeFocused();
    await expect(component.getByLabel('Selected value')).toHaveText('79');

    await select.click();
    await expect(select).toHaveValue('');
    await expect(page.getByRole('option', { name: 'Timezone 80', exact: true })).toBeInViewport();
    await select.fill('unknown timezone');
    await page.keyboard.press('Escape');
    await expect(select).toBeFocused();
    await expect(select).toHaveValue('Timezone 80');

    await select.click();
    await select.fill('Timezone 12');
    await select.fill('');
    await expect(select).toBeFocused();
    await expect(select).toHaveValue('');
    await expect(page.getByRole('option', { name: 'Timezone 80', exact: true })).toBeInViewport();
    await page.getByRole('option', { name: 'Timezone 79', exact: true }).click();
    await expect(select).toHaveValue('Timezone 79');
    await expect(select).toBeFocused();
  });
}

test('keeps popup actions reachable by keyboard without selecting a value', async ({ page, mount }) => {
  const component = await mount('FloatingSelect/Searchable', { actions: true });
  const select = component.getByRole('combobox', { name: 'Timezone', exact: true });
  await select.click();
  await select.fill('Timezone 7');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Add timezone' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Edit Timezone 7', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(component.getByLabel('Last action')).toHaveText('6');
  await expect(component.getByLabel('Selected value')).toHaveText('0');
  await expect(select).toBeFocused();
});

test('Escape closes the dropdown without discarding its parent editor draft', async ({ page, mount }) => {
  const component = await mount('Modal/DropdownEditor');
  await component.getByRole('button', { name: 'Open editor' }).click();
  const editor = page.getByRole('dialog', { name: 'Editor', exact: true });
  const name = editor.getByRole('textbox', { name: 'Name', exact: true });
  await name.fill('unsaved draft');
  const select = editor.getByRole('combobox', { name: 'Choice', exact: true });
  await select.click();

  await page.keyboard.press('Escape');

  await expect(select).toBeFocused();
  await expect(select).toHaveAttribute('aria-expanded', 'false');
  await expect(name).toHaveValue('unsaved draft');
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
});
