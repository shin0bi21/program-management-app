import type { ReactNode } from 'react';
import type { DateRange } from '../../utils/dateRange';

/** Width of one day column, in pixels. */
export const PERIOD_WIDTH = 150;

/** Width of the sticky row header that covers the start of the viewport, in pixels. */
export const ROW_HEADER_WIDTH = 150;

/** Height of every resource row, in pixels. */
export const ROW_HEIGHT = 150;

/** Minimum shape of a calendar row or a source record; `id` is stable and unique. */
export interface CalendarRecord {
  id: string;
}

/** Half-open column interval (`start` inclusive, `end` exclusive). */
export interface CalendarPeriod {
  key: string;
  start: string;
  end: string;
}

/** Resource row ID → that row's source records. */
export type RowRecords<TRecord> = Record<string, readonly TRecord[] | undefined>;

/** Horizontal scroll position: the first visible day and the pixels scrolled into it. */
export interface CalendarPosition {
  date: string;
  offset: number;
}

export interface CalendarItemDetail {
  label: string;
  value: ReactNode;
  multiline?: boolean;
  sectionStart?: boolean;
}

export interface CalendarItemAction {
  id: string;
  label: string;
  onClick: () => void;
  variant?: 'danger';
}

/**
 * Everything the calendar needs to place, show, and interact with one record; its `id` is the record's `id`.
 * Pages build it from their own records; leaving out an optional field leaves out that display or interaction.
 */
export interface CalendarItem extends CalendarRecord, DateRange {
  ariaLabel: string;
  draggable?: boolean;
  resizable?: boolean;
  className?: string;
  leading?: ReactNode;
  summary: ReactNode;
  detailTitle?: ReactNode;
  detailBadges?: ReactNode;
  details: readonly CalendarItemDetail[];
  actions?: readonly CalendarItemAction[];
  onEdit?: () => void;
  onDelete?: () => void;
}

/** One displayed item with the row and source record it was built from. */
export interface CalendarItemContext<TRow, TRecord> {
  row: TRow;
  record: TRecord;
  item: CalendarItem;
}

export interface ItemResizeContext<TRow, TRecord> {
  row: TRow;
  record: TRecord;
  originalRange: DateRange;
  nextRange: DateRange;
  edge: 'start' | 'end';
}

export interface ItemMoveContext<TRow, TRecord> {
  row: TRow;
  record: TRecord;
  originalRange: DateRange;
  destinationRow: TRow;
  nextRange: DateRange;
}

export interface RenderRowContext<TRow> {
  row: TRow;
}

export interface CalendarCellContext<TRow> {
  row: TRow;
  period: CalendarPeriod;
}

export interface TimelineCalendarProps<TRow extends CalendarRecord, TRecord extends CalendarRecord> {
  ariaLabel?: string;
  actions?: ReactNode;

  initialDate?: string;
  position?: CalendarPosition | null;
  onPositionChange?: (position: CalendarPosition) => void;
  dateRange?: DateRange;
  onInitialPeriods?: (periods: readonly CalendarPeriod[]) => void;
  onPeriodsBuilt?: (periods: readonly CalendarPeriod[], direction: 'left' | 'right') => void;
  onPeriodsReset?: (periods: readonly CalendarPeriod[]) => void;

  rows: readonly TRow[];
  rowHeader?: ReactNode;
  renderRow: (context: RenderRowContext<TRow>) => ReactNode;
  selectedRowId?: string | null;
  onRowSelect?: (row: TRow, source?: 'row' | 'item') => void;

  records: RowRecords<TRecord>;
  getItem: (record: TRecord, row: TRow) => CalendarItem;
  selectedItemId?: string | null;

  onItemActivate?: (context: CalendarItemContext<TRow, TRecord>) => void;
  canItemMove?: (context: ItemMoveContext<TRow, TRecord>) => boolean;
  onItemMove?: (context: ItemMoveContext<TRow, TRecord>) => void | Promise<void>;
  onItemResize?: (context: ItemResizeContext<TRow, TRecord>) => void | Promise<void>;

  onCellActivate?: (context: CalendarCellContext<TRow>) => void;
  canActivateRowCells?: (row: TRow) => boolean;

  loading?: boolean;
  error?: string | null;
  errorTitle?: string;
  onRetry?: () => void;
}
