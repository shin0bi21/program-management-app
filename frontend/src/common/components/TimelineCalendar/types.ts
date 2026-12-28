import type { ReactNode } from 'react';
import type { DateRange } from '../../utils/dateRange';

/** Half-open column interval (`start` inclusive, `end` exclusive). */
export interface CalendarPeriod {
  key: string;
  start: string;
  end: string;
}

/** Inclusive period key range (`start === end` for single-period items). */
export interface ItemRange {
  start: string;
  end: string;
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

export interface CalendarItem {
  ariaLabel: string;
  selected?: boolean;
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

export interface CalendarItemContext<TRow, TItemData> {
  row: TRow;
  data: TItemData;
  range: ItemRange;
}

export interface ItemResizeContext<TRow, TItemData> {
  row: TRow;
  item: TItemData;
  originalRange: ItemRange;
  nextRange: ItemRange;
  edge: 'start' | 'end';
}

export interface ItemMoveContext<TRow, TItemData> {
  row: TRow;
  item: TItemData;
  originalRange: ItemRange;
  destinationRow: TRow;
  nextRange: ItemRange;
}

export interface ItemCapabilities {
  draggable?: boolean;
  resizable?: boolean;
}

export interface PeriodDefinition {
  navigate?: (anchor: string, direction: 'previous' | 'next') => string;
  buildInitial: (anchor: string, count: number) => CalendarPeriod[];
  formatLabel: (period: CalendarPeriod) => string;
}

export interface RenderRowContext<TRow> {
  row: TRow;
  index: number;
}

export interface CalendarCellContext<TRow, TItemData> {
  row: TRow;
  rowIndex: number;
  period: CalendarPeriod;
  items: readonly TItemData[];
}

export interface TimelineCalendarProps<TRow, TItemData> {
  ariaLabel?: string;
  rowHeight?: number;
  overscanRows?: number;

  periodDefinition?: PeriodDefinition;
  initialDate?: string;
  positionStorageKey?: string;
  periodCount?: number;
  dateRange?: DateRange;
  overscanPeriods?: number;
  onInitialPeriods?: (periods: readonly CalendarPeriod[]) => void;
  onPeriodsBuilt?: (periods: readonly CalendarPeriod[], direction: 'left' | 'right') => void;
  onPeriodsReset?: (periods: readonly CalendarPeriod[]) => void;

  showToolbar?: boolean;
  showTodayButton?: boolean;
  navigateDate?: (anchor: string, direction: 'previous' | 'next') => string;

  rows: readonly TRow[];
  rowHeader?: ReactNode;
  getRowId: (row: TRow) => string;
  renderRow: (context: RenderRowContext<TRow>) => ReactNode;
  selectedRowId?: string | null;
  onRowSelect?: (row: TRow, source?: 'row' | 'item') => void;

  items: Record<string, readonly TItemData[] | undefined>;
  getItemId: (item: TItemData) => string;
  getItemRange: (item: TItemData) => ItemRange;
  getItem: (context: CalendarItemContext<TRow, TItemData>) => CalendarItem;
  getItemCapabilities?: (context: CalendarItemContext<TRow, TItemData>) => ItemCapabilities;
  selectedItemId?: string | null;

  onItemActivate?: (context: CalendarItemContext<TRow, TItemData>) => void;
  canItemMove?: (context: ItemMoveContext<TRow, TItemData>) => boolean;
  onItemMove?: (context: ItemMoveContext<TRow, TItemData>) => void | Promise<void>;
  onItemResize?: (context: ItemResizeContext<TRow, TItemData>) => void | Promise<void>;
  dragEdgeSize?: number;
  dragScrollSpeed?: number;

  onCellActivate?: (context: CalendarCellContext<TRow, TItemData>) => void;
  canActivateRowCells?: (row: TRow) => boolean;

  loading?: boolean;
  error?: string | null;
  errorTitle?: string;
  onRetry?: () => void;
}
