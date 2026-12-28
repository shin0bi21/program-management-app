import type { ItemPlacement, TimelineCalendarContextValue } from './calendarContext';
import type { CalendarItemContext } from './types';
import { buildInitialDayPeriods } from './utils/periods';

const defaultPeriods = [19, 20, 21, 22].map(day => ({
  key: `2026-08-${day}`,
  start: `2026-08-${String(day).padStart(2, '0')}`,
  end: `2026-08-${String(day + 1).padStart(2, '0')}`,
}));

/** Builds an internal ItemPlacement fixture for TimelineCalendar unit tests. */
export function makeItemPlacement<TRow, TItemData>(
  target: CalendarItemContext<TRow, TItemData>,
  overrides: Partial<ItemPlacement<TRow, TItemData>> = {},
): ItemPlacement<TRow, TItemData> {
  return {
    target,
    stateRef: {
      current: {
        periods: defaultPeriods,
        rows: [target.row],
        getRowId: () => 'row-1',
      },
    },
    layout: {
      rowId: 'row-1',
      style: { gridColumn: '3 / 5', gridRow: 1, top: 8, height: 26 },
      density: 'normal', hideSummary: false, startsInWindow: true, endsInWindow: true,
    },
    movable: false,
    resizable: false,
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
export function makeCalendarContext<TRow, TItemData>(
  overrides: Partial<TimelineCalendarContextValue<TRow, TItemData>> = {},
): TimelineCalendarContextValue<TRow, TItemData> {
  const periods = overrides.periods ?? buildInitialDayPeriods('2026-08-19', 1);
  const placement = makeItemPlacement<TRow, TItemData>({
    row: undefined as TRow,
    data: undefined as TItemData,
    range: { start: periods[0].key, end: periods[0].key },
  });
  return {
    gridColumns: `100px 0 repeat(${periods.length}, 145px)`,
    rowHeight: 80,
    leadingPeriodWidth: 0,
    periods,
    formatPeriodLabel: period => period.key,
    today: periods[0].start,
    rowHeader: 'Row',
    getRowId: () => 'row-1',
    renderRow: () => 'Row',
    rowSelectable: false,
    cellsActivatable: false,
    getItemId: () => 'item-1',
    getItemRange: () => ({ start: periods[0].key, end: periods[0].key }),
    getItem: () => ({ ariaLabel: 'Item', summary: 'Item', details: [] }),
    itemsMovable: false,
    itemsResizable: false,
    itemEnvironment: placement.environment,
    itemState: placement.stateRef,
    ...overrides,
  };
}
