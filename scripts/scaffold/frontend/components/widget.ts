// Plans a table, calendar, modal, or dashboard with its supporting files and test outlines, each pointing at a live reference.
import { join } from 'node:path';
import { createEmptyPlan, testOutline, toCamelCase, type ScaffoldPlan } from '../../shared/workspace.ts';
import type { ScaffoldContext } from '../context.ts';

interface WidgetFile {
  /** Path inside the widget's folder. */
  path: string;
  /** Export name, or the subject of a test. */
  name: string;
  /** Live file to build this one like. */
  reference: string;
}

interface Widget {
  suffix: string;
  reference: string;
  /** Whether the widget is typed from the backend contract named after it. */
  typed: boolean;
  stubs: (Domain: string, domain: string) => (WidgetFile & { summary: string })[];
  tests: (Domain: string) => (WidgetFile & { sections: readonly string[] })[];
}

const TASK_COMPONENTS = 'frontend/src/pages/Staff/Tasks/components';

/** Each widget's files and the test sections its guide lists. The domain is the widget's name without its suffix. */
const WIDGETS = {
  table: {
    suffix: 'Table',
    reference: `${TASK_COMPONENTS}/TaskTable`,
    typed: true,
    stubs: (Domain, domain) => [
      { path: `${Domain}Table.tsx`, name: `${Domain}Table`, summary: 'Displays filtered rows in the selected server sort order.', reference: 'TaskTable.tsx' },
      { path: `api/${domain}Table.api.ts`, name: `get${Domain}TableData`, summary: 'Loads one page of rows.', reference: 'api/taskTable.api.ts' },
      { path: `hooks/use${Domain}TableData.ts`, name: `use${Domain}TableData`, summary: 'Loads the rows for the applied filters and order.', reference: 'hooks/useTaskTableData.ts' },
      { path: `hooks/use${Domain}Table.tsx`, name: `use${Domain}Table`, summary: 'Defines the columns.', reference: 'hooks/useTaskTable.tsx' },
      { path: `${Domain}ActionsMenu.tsx`, name: `${Domain}ActionsMenu`, summary: "Lists a row's actions.", reference: 'TaskActionsMenu.tsx' },
    ],
    tests: Domain => [
      { path: `${Domain}Table.test.tsx`, name: `${Domain}Table`, sections: ['Load', 'Select'], reference: 'TaskTable.test.tsx' },
      { path: `hooks/use${Domain}Table.test.tsx`, name: `use${Domain}Table`, sections: ['Show values', 'Read-only', 'Row actions'], reference: 'hooks/useTaskTable.test.tsx' },
      { path: `${Domain}ActionsMenu.test.tsx`, name: `${Domain}ActionsMenu`, sections: ['Read-only', 'Row actions'], reference: 'TaskActionsMenu.test.tsx' },
    ],
  },
  calendar: {
    suffix: 'Calendar',
    reference: `${TASK_COMPONENTS}/TaskCalendar`,
    typed: true,
    stubs: (Domain, domain) => [
      { path: `${Domain}Calendar.tsx`, name: `${Domain}Calendar`, summary: 'Displays records by date.', reference: 'TaskCalendar.tsx' },
      { path: `api/${domain}Calendar.api.ts`, name: `get${Domain}CalendarData`, summary: 'Loads the records in a date range.', reference: 'api/taskCalendar.api.ts' },
      { path: `hooks/use${Domain}CalendarData.ts`, name: `use${Domain}CalendarData`, summary: 'Loads date ranges and applies saved changes.', reference: 'hooks/useTaskCalendarData.ts' },
      { path: `${Domain}Item/${Domain}Item.tsx`, name: `build${Domain}Item`, summary: 'Builds the calendar item for one record.', reference: 'TaskItem/TaskItem.tsx' },
    ],
    tests: Domain => [
      {
        path: `${Domain}Calendar.test.tsx`,
        name: `${Domain}Calendar`,
        sections: ['Load', 'Read-only', 'Select', 'Add', 'Edit and delete', 'Move and resize', 'Update after a save'],
        reference: 'TaskCalendar.test.tsx',
      },
      { path: `${Domain}Item/${Domain}Item.test.tsx`, name: `${Domain}Item`, sections: ['Show values', 'Item actions'], reference: 'TaskItem/TaskItem.test.tsx' },
    ],
  },
  dashboard: {
    suffix: 'Dashboard',
    reference: 'frontend/src/pages/Programming/Programs/components/ProgramOverviewDashboard',
    typed: false,
    stubs: (Domain, domain) => [
      { path: `${Domain}Dashboard.tsx`, name: `${Domain}Dashboard`, summary: 'Shows more about the selected record.', reference: 'ProgramOverviewDashboard.tsx' },
      { path: `api/${domain}.api.ts`, name: `get${Domain}`, summary: "Loads the selected record's details.", reference: 'api/programOverview.api.ts' },
      { path: `hooks/use${Domain}Data.ts`, name: `use${Domain}Data`, summary: 'Loads the details once a record is selected.', reference: 'hooks/useProgramOverviewData.ts' },
    ],
    tests: Domain => [
      {
        path: `${Domain}Dashboard.test.tsx`,
        name: `${Domain}Dashboard`,
        sections: ['Nothing selected', 'Loading', 'Failed load and retry', 'Empty', 'Data', 'Read-only', 'Actions'],
        reference: 'ProgramOverviewDashboard.test.tsx',
      },
    ],
  },
  modal: {
    suffix: 'Modal',
    reference: `${TASK_COMPONENTS}/TaskModal`,
    typed: true,
    stubs: Domain => [
      { path: `${Domain}Modal.tsx`, name: `${Domain}Modal`, summary: 'Adds or edits one record in a validated form.', reference: 'TaskModal.tsx' },
      { path: `hooks/use${Domain}Modal.ts`, name: `use${Domain}Modal`, summary: 'Sets up the form and the logic between its fields.', reference: 'hooks/useTaskModal.ts' },
    ],
    tests: Domain => [
      { path: `hooks/use${Domain}Modal.test.ts`, name: `use${Domain}Modal`, sections: ['Open', 'Save', 'Form logic'], reference: 'hooks/useTaskModal.test.ts' },
    ],
  },
} satisfies Record<string, Widget>;

type WidgetKind = keyof typeof WIDGETS;

/** Checks a CLI preset name against the widget kinds. @example isWidgetKind('table') // true */
export function isWidgetKind(kind: string): kind is WidgetKind {
  return Object.hasOwn(WIDGETS, kind);
}

/**
 * Plans `<owner>/<Name>/` with the widget's stubs and test outlines; typed widgets name their backend contract.
 * @example widgetPlan(context, 'table', 'frontend/src/pages/Admin/Budgets/components', 'BudgetTable')
 */
export function widgetPlan(
  context: ScaffoldContext,
  kind: WidgetKind,
  ownerPath: string,
  name: string,
  backendPath?: string,
): ScaffoldPlan {
  const { suffix, reference, typed, stubs, tests }: Widget = WIDGETS[kind];
  context.assertName(name, `${suffix} name`, suffix);
  if (!typed && backendPath !== undefined) throw new Error(`--backend is not used by the ${kind} preset.`);

  const directory = join(context.owner(ownerPath, `${suffix} owner`), name);
  const Domain = name.slice(0, -suffix.length);
  const contract = typed ? context.contract(ownerPath, Domain, backendPath) : undefined;
  const plan = createEmptyPlan();

  for (const file of stubs(Domain, toCamelCase(Domain))) {
    const path = join(directory, file.path);
    plan.set(path, context.stub(path, { ...file, reference: `${reference}/${file.reference}`, contract }));
  }
  for (const file of tests(Domain)) {
    const path = join(directory, file.path);
    plan.set(path, testOutline(context.workspace, path, file.name, file.sections, `${reference}/${file.reference}`));
  }
  return plan;
}
