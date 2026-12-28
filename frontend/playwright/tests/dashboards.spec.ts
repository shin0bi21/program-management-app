import { expect, test } from '@playwright/test';
import type {} from '../gallery/window';

for (const width of [1280, 390]) {
  test.describe(`dashboards at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const { story, height } of [
      { story: 'Dashboard/LoadingAndOverflow', height: '125px' },
      { story: 'pages/Programming/Programs/components/ProgramOverviewDashboard/ProgramOverviewDashboard/ProgramDashboard', height: '125px' },
    ]) {
      test(`${story} retains the standard height while loading`, async ({ page, mount }) => {
        const component = await mount(story);
        const dashboard = component.locator('.dashboard');
        await expect(dashboard).toHaveCSS('height', height);

        if (story === 'Dashboard/LoadingAndOverflow') await component.getByRole('button', { name: 'Toggle loading' }).click();
        else await page.evaluate(story => window.mount({ story, props: { loading: true } }), story);
        await expect(component.getByRole('status').first()).toBeVisible();
        await expect(dashboard).toHaveCSS('height', height);
      });
    }

    test('keeps the height of a narrow Hours summary while loading', async ({ page, mount }) => {
      const story = 'HoursBreakdownAction/HoursSummary';
      const component = await mount(story);
      const dashboard = component.locator('.dashboard');

      // The story is narrow enough to wrap its action below the metrics, past the 75px standard height.
      const height = await dashboard.evaluate(element => getComputedStyle(element).height);
      expect(parseFloat(height)).toBeGreaterThan(75);

      await page.evaluate(story => window.mount({ story, props: { loading: true } }), story);
      await expect(component.getByRole('status').first()).toBeVisible();
      await expect(dashboard).toHaveCSS('height', height);
    });

    test('scrolls overflowing notes inside the dashboard and preserves its header when loading', async ({ mount }) => {
      const component = await mount('Dashboard/LoadingAndOverflow');
      const dashboard = component.locator('.dashboard');
      const content = dashboard.locator(':scope > .content');
      const heading = component.getByRole('heading', { name: 'Notes' });
      const originalHeader = await heading.boundingBox();

      await expect(content).toHaveCSS('overflow-y', 'auto');
      expect(await content.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
      await content.evaluate(element => { element.scrollTop = element.scrollHeight; });
      expect(await content.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
      expect(await heading.boundingBox()).toEqual(originalHeader);

      await component.getByRole('button', { name: 'Toggle loading' }).click();
      await expect(component.getByRole('status', { name: 'Loading notes…' })).toBeVisible();
      await expect(dashboard).toHaveCSS('height', '125px');
      expect(await heading.boundingBox()).toEqual(originalHeader);
    });

    test('keeps the task summary compact and shows the schedule for open tasks', async ({ mount }) => {
      const component = await mount('TaskOverviewDashboard/TaskSummary');
      const dashboard = component.locator('.dashboard');
      const content = dashboard.locator(':scope > .content');
      const action = component.getByRole('button', { name: 'See Breakdown' });
      const actionBox = await action.boundingBox();
      const open = dashboard.getByText('Open', { exact: true });
      const overdue = dashboard.getByText('Overdue', { exact: true });

      await expect(dashboard).toHaveCSS('height', '75px');
      await expect(dashboard).toHaveCSS('padding', '16px');
      await expect(content).toHaveCSS('overflow-y', 'auto');
      await expect(overdue).toHaveCSS('color', 'rgb(155, 44, 44)');
      const openTop = (await open.boundingBox())!.y;
      const overdueTop = (await overdue.boundingBox())!.y;
      if (width === 390) {
        expect(overdueTop).toBeGreaterThan(openTop);
        await content.evaluate(element => { element.scrollTop = element.scrollHeight; });
        expect(await content.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
      } else {
        expect(overdueTop).toBe(openTop);
      }
      expect(await action.boundingBox()).toEqual(actionBox);

      await action.click();
      const dialog = component.getByRole('dialog', { name: 'Zoe Wilson' });
      const summary = dialog.getByLabel('Task summary');
      await expect(summary).toHaveCSS('display', 'grid');
      for (const [name, background] of [
        ['Upcoming', 'rgb(227, 242, 253)'],
        ['In Progress', 'rgb(254, 243, 199)'],
        ['Overdue', 'rgb(254, 242, 242)'],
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
