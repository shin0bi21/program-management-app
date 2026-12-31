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
  stubs: (prefix: string, camelPrefix: string) => (WidgetFile & { summary: string })[];
  tests: (prefix: string) => (WidgetFile & { sections: readonly string[] })[];
}

const TASK_COMPONENTS = 'frontend/src/pages/Staff/Tasks/components';

/** Each widget's files and the test sections its guide lists. The domain is the widget's name without its suffix. */
const WIDGETS = {
  table: {
    suffix: 'Table',
    reference: `${TASK_COMPONENTS}/TaskTable`,
    typed: true,
    stubs: (prefix, camelPrefix) => [
      { path: `${prefix}Table.tsx`, name: `${prefix}Table`, summary: 'Displays filtered rows and saves the changes made from them.', reference: 'TaskTable.tsx' },
      { path: `api/${camelPrefix}Table.api.ts`, name: `get${prefix}TableData`, summary: 'Loads one page of rows.', reference: 'api/taskTable.api.ts' },
      { path: `hooks/use${prefix}TableData.ts`, name: `use${prefix}TableData`, summary: 'Loads the rows for the applied filters and order.', reference: 'hooks/useTaskTableData.ts' },
      { path: `hooks/use${prefix}Table.tsx`, name: `use${prefix}Table`, summary: 'Defines the columns.', reference: 'hooks/useTaskTable.tsx' },
      { path: `${prefix}ActionsMenu.tsx`, name: `${prefix}ActionsMenu`, summary: "Lists a row's actions.", reference: 'TaskActionsMenu.tsx' },
    ],
    tests: prefix => [
      { path: `${prefix}Table.test.tsx`, name: `${prefix}Table`, sections: ['Load', 'Select', 'Read-only', 'Add', 'Edit', 'Other changes', 'Delete'], reference: 'TaskTable.test.tsx' },
      { path: `hooks/use${prefix}Table.test.tsx`, name: `use${prefix}Table`, sections: ['Show values', 'Read-only', 'Row actions'], reference: 'hooks/useTaskTable.test.tsx' },
      { path: `${prefix}ActionsMenu.test.tsx`, name: `${prefix}ActionsMenu`, sections: ['Read-only', 'Row actions'], reference: 'TaskActionsMenu.test.tsx' },
    ],
  },
  calendar: {
    suffix: 'Calendar',
    reference: `${TASK_COMPONENTS}/TaskCalendar`,
    typed: true,
    stubs: (prefix, camelPrefix) => [
      { path: `${prefix}Calendar.tsx`, name: `${prefix}Calendar`, summary: 'Displays records by date and saves the changes made on the calendar.', reference: 'TaskCalendar.tsx' },
      { path: `api/${camelPrefix}Calendar.api.ts`, name: `get${prefix}CalendarData`, summary: 'Loads the records in a date range.', reference: 'api/taskCalendar.api.ts' },
      { path: `hooks/use${prefix}CalendarData.ts`, name: `use${prefix}CalendarData`, summary: 'Loads date ranges and applies saved changes.', reference: 'hooks/useTaskCalendarData.ts' },
      { path: `${prefix}Item/${prefix}Item.tsx`, name: `build${prefix}Item`, summary: 'Builds the calendar item for one record.', reference: 'TaskItem/TaskItem.tsx' },
    ],
    tests: prefix => [
      {
        path: `${prefix}Calendar.test.tsx`,
        name: `${prefix}Calendar`,
        sections: ['Load', 'Read-only', 'Select', 'Add', 'Edit', 'Other changes', 'Delete', 'Move and resize'],
        reference: 'TaskCalendar.test.tsx',
      },
      { path: `${prefix}Item/${prefix}Item.test.tsx`, name: `${prefix}Item`, sections: ['Show values', 'Item actions'], reference: 'TaskItem/TaskItem.test.tsx' },
    ],
  },
  dashboard: {
    suffix: 'Dashboard',
    reference: 'frontend/src/pages/Programming/Programs/components/ProgramOverviewDashboard',
    typed: false,
    stubs: (prefix, camelPrefix) => [
      { path: `${prefix}Dashboard.tsx`, name: `${prefix}Dashboard`, summary: 'Shows more about the selected record.', reference: 'ProgramOverviewDashboard.tsx' },
      { path: `api/${camelPrefix}.api.ts`, name: `get${prefix}`, summary: "Loads the selected record's details.", reference: 'api/programOverview.api.ts' },
      { path: `hooks/use${prefix}Data.ts`, name: `use${prefix}Data`, summary: 'Loads the details once a record is selected.', reference: 'hooks/useProgramOverviewData.ts' },
    ],
    tests: prefix => [
      {
        path: `${prefix}Dashboard.test.tsx`,
        name: `${prefix}Dashboard`,
        sections: ['Nothing selected', 'Loading', 'Failed load and retry', 'Empty', 'Data', 'Read-only', 'Actions'],
        reference: 'ProgramOverviewDashboard.test.tsx',
      },
    ],
  },
  modal: {
    suffix: 'Modal',
    reference: `${TASK_COMPONENTS}/TaskModal`,
    typed: true,
    stubs: prefix => [
      { path: `${prefix}Modal.tsx`, name: `${prefix}Modal`, summary: 'Adds or edits one record and saves it.', reference: 'TaskModal.tsx' },
      { path: `hooks/use${prefix}Modal.ts`, name: `use${prefix}Modal`, summary: 'Sets up the form and the logic between its fields.', reference: 'hooks/useTaskModal.ts' },
    ],
    tests: prefix => [
      { path: `${prefix}Modal.test.tsx`, name: `${prefix}Modal`, sections: ['Options', 'Save'], reference: 'TaskModal.test.tsx' },
      { path: `hooks/use${prefix}Modal.test.ts`, name: `use${prefix}Modal`, sections: ['Open', 'Save', 'Form logic'], reference: 'hooks/useTaskModal.test.ts' },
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
  const prefix = name.slice(0, -suffix.length);
  const contract = typed ? context.contract(ownerPath, prefix, backendPath) : undefined;
  const plan = createEmptyPlan();

  for (const file of stubs(prefix, toCamelCase(prefix))) {
    const path = join(directory, file.path);
    plan.set(path, context.stub(path, { ...file, reference: `${reference}/${file.reference}`, contract }));
  }
  for (const file of tests(prefix)) {
    const path = join(directory, file.path);
    plan.set(path, testOutline(context.workspace, path, file.name, file.sections, `${reference}/${file.reference}`));
  }
  return plan;
}
