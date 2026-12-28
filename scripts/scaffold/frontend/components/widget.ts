// Plans a table, calendar, modal, or dashboard stub that points at the matching Tasks widget as its live reference.
import { join } from 'node:path';
import { createEmptyPlan, type ScaffoldPlan } from '../../shared/workspace.ts';
import type { ScaffoldContext } from '../context.ts';

const REFERENCE_COMPONENTS = 'frontend/src/pages/Staff/Tasks/components';

/** Each widget kind's summary, live reference, and whether it is typed from a backend contract. */
const WIDGETS = {
  table: { suffix: 'Table', summary: 'Displays filtered rows in the selected server sort order.', reference: 'TaskTable/TaskTable.tsx', typed: true },
  calendar: { suffix: 'Calendar', summary: 'Displays buffered records across calendar periods.', reference: 'TaskCalendar/TaskCalendar.tsx', typed: true },
  modal: { suffix: 'Modal', summary: 'Adds or edits one record in a validated form.', reference: 'TaskModal/TaskModal.tsx', typed: true },
  dashboard: { suffix: 'Dashboard', summary: 'Displays a summary dashboard.', reference: 'TaskDashboard/TaskOverviewDashboard/TaskOverviewDashboard.tsx', typed: false },
} as const;

type WidgetKind = keyof typeof WIDGETS;

/** Checks a CLI preset name against the widget kinds. @example isWidgetKind('table') // true */
export function isWidgetKind(kind: string): kind is WidgetKind {
  return Object.hasOwn(WIDGETS, kind);
}

/**
 * Plans `<owner>/<Name>/<Name>.tsx`; table, calendar, and modal stubs name the backend contract they are typed from.
 * @example widgetPlan(context, 'table', 'frontend/src/pages/Admin/Budgets/components', 'BudgetTable')
 */
export function widgetPlan(
  context: ScaffoldContext,
  kind: WidgetKind,
  ownerPath: string,
  name: string,
  backendPath?: string,
): ScaffoldPlan {
  const { suffix, summary, reference, typed } = WIDGETS[kind];
  context.assertName(name, `${suffix} name`, suffix);
  if (!typed && backendPath !== undefined) throw new Error(`--backend is not used by the ${kind} preset.`);

  const owner = context.owner(ownerPath, `${suffix} owner`);
  const filePath = join(owner, name, `${name}.tsx`);
  const contract = typed ? context.contract(ownerPath, name.slice(0, -suffix.length), backendPath) : undefined;

  const plan = createEmptyPlan();
  plan.set(filePath, context.stub(filePath, { name, summary, reference: `${REFERENCE_COMPONENTS}/${reference}`, contract }));
  return plan;
}
