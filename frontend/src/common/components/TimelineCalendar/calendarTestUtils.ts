import type { ItemPlacement, TimelineCalendarContextValue } from './calendarContext';
import type { CalendarItem } from './types';
import { buildInitialDayPeriods } from './utils/periods';

const defaultPeriods = [19, 20, 21, 22].map(day => ({
  key: `2026-08-${day}`,
  start: `2026-08-${String(day).padStart(2, '0')}`,
  end: `2026-08-${String(day + 1).padStart(2, '0')}`,
}));

/** Builds a two-day calendar item. @example makeCalendarItem({ draggable: true }) // movable item-1 */
export function makeCalendarItem(overrides: Partial<CalendarItem> = {}): CalendarItem {
  return {
    id: 'item-1', start: '2026-08-19', end: '2026-08-20',
    ariaLabel: 'Item', summary: 'Item', details: [],
    ...overrides,
  };
}

/** Builds an internal ItemPlacement fixture for TimelineCalendar unit tests. */
export function makeItemPlacement(
  item: Partial<CalendarItem> = {},
  overrides: Partial<ItemPlacement> = {},
): ItemPlacement {
  const row = { id: 'row-1' };
  const calendarItem = makeCalendarItem(item);

  return {
    target: { row, record: { id: calendarItem.id }, item: calendarItem },
    stateRef: {
      current: {
        periods: defaultPeriods,
        rows: [row],
      },
    },
    layout: {
      rowId: row.id,
      style: { gridColumn: '3 / 5', gridRow: 1, top: 8, height: 26 },
      density: 'normal', hideSummary: false, startsInWindow: true, endsInWindow: true,
    },
    onSelect: () => undefined,
    onActivate: () => undefined,
    environment: {
      viewportRef: { current: null },
      periodWidth: 100, coveredLeftWidth: 0, dragEdgeSize: 40, dragScrollSpeed: 12,
      onPointerSessionRequest: () => false,
      onClickSuppressionRequest: () => undefined,
      isClickSuppressed: () => false,
    },
    ...overrides,
  };
}

/** Builds a TimelineCalendarContextValue fixture for Grid and Row unit tests. */
export function makeCalendarContext(
  overrides: Partial<TimelineCalendarContextValue> = {},
): TimelineCalendarContextValue {
  const periods = overrides.periods ?? buildInitialDayPeriods('2026-08-19', 1);
  const placement = makeItemPlacement();
  return {
    gridColumns: `100px 0 repeat(${periods.length}, 145px)`,
    rowHeight: 80,
    leadingPeriodWidth: 0,
    periods,
    formatPeriodLabel: period => period.key,
    today: periods[0].start,
    rowHeader: 'Row',
    renderRow: () => 'Row',
    rowSelectable: false,
    cellsActivatable: false,
    getItem: record => makeCalendarItem({ id: record.id, start: periods[0].key, end: periods[0].key }),
    itemEnvironment: placement.environment,
    stateRef: placement.stateRef,
    ...overrides,
  };
}
