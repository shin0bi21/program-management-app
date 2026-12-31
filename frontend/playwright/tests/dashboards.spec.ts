import { expect, test } from '@playwright/test';

for (const width of [1280, 390]) {
  test.describe(`dashboards at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test('uses the standard height while loading and loaded', async ({ mount }) => {
      const component = await mount('Dashboard/Loading');
      const dashboard = component.locator('.dashboard');
      await expect(dashboard).toHaveCSS('height', '75px');

      await component.getByRole('button', { name: 'Toggle loading' }).click();
      await expect(component.getByRole('status')).toHaveText('Loading notes…');
      await expect(dashboard).toHaveCSS('height', '75px');
    });

    test('keeps every value and action inside a narrow card', async ({ mount }) => {
      const component = await mount('pages/Programming/Programs/components/ProgramOverviewDashboard/ProgramOverviewDashboard/ProgramDashboard');
      const dashboard = component.locator('.dashboard');
      await expect(dashboard.locator('dd').first()).toBeVisible();
      expect(await dashboard.evaluate(element => (
        element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth
      ))).toBe(true);
    });

    test('keeps the task summary compact and shows the schedule for open tasks', async ({ mount }) => {
      const component = await mount('TaskOverviewDashboard/TaskSummary');
      const dashboard = component.locator('.dashboard');
      const action = component.getByRole('button', { name: 'See Breakdown' });
      const open = dashboard.getByText('Open', { exact: true });
      const overdue = dashboard.getByText('Overdue', { exact: true });

      await expect(dashboard).toHaveCSS('padding', '16px');
      await expect(overdue).toHaveCSS('color', 'rgb(155, 44, 44)');
      const openTop = (await open.boundingBox())!.y;
      const overdueTop = (await overdue.boundingBox())!.y;
      if (width === 390) {
        expect(overdueTop).toBeGreaterThan(openTop);
      } else {
        expect(overdueTop).toBe(openTop);
        await expect(dashboard).toHaveCSS('height', '75px');
      }

      await action.click();
      const dialog = component.getByRole('dialog', { name: 'Zoe Wilson' });
      const summary = dialog.getByLabel('Task summary');
      await expect(summary).toHaveCSS('display', 'grid');
      for (const [name, background] of [
        ['Upcoming', 'rgb(227, 242, 253)'],
        ['In Progress', 'rgb(254, 243, 199)'],
        ['Overdue', 'rgb(245, 196, 192)'],
      ]) {
        const section = dialog.getByRole('region', { name });
        await expect(section).toHaveCSS('border-left-width', '4px');
        await expect(section).toHaveCSS('background-color', background);
      }
      await expect(dialog.getByRole('listitem')).toHaveCount(8);
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(action).toBeFocused();
    });

    test('keeps program table rows visible below the sticky header', async ({ mount }) => {
      const component = await mount('ProgramTable/ProgramManagementTable');
      const table = component.getByRole('table', { name: 'Programs', exact: true });
      await expect(table.getByRole('row')).toHaveCount(3);
      const operations = table.getByRole('row').filter({ hasText: 'Operations' });
      await expect(operations.getByRole('cell', { name: 'Internal' })).toBeVisible();
      const geometry = await table.evaluate(element => ({
        viewport: element.closest('.table-wrapper')!.clientHeight,
        header: element.querySelector('thead')!.getBoundingClientRect().height,
        row: element.querySelector('tbody tr')!.getBoundingClientRect().height,
      }));
      expect(geometry.viewport).toBeGreaterThanOrEqual(geometry.header + geometry.row);
    });
  });
}
