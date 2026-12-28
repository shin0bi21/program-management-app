import { createContext, useContext, type CSSProperties, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import type { ItemDensity } from './components/Row/utils/itemPosition';
import type { StartPointerSession } from './hooks/usePointerSession/usePointerSession';
import type {
  CalendarCellContext,
  CalendarItem,
  CalendarItemContext,
  CalendarPeriod,
  ItemCapabilities,
  ItemMoveContext,
  ItemRange,
  ItemResizeContext,
  RenderRowContext,
} from './types';

export interface ItemLayout {
  rowId: string;
  style: CSSProperties;
  density: ItemDensity;
  hideSummary: boolean;
  startsInWindow: boolean;
  endsInWindow: boolean;
}

export interface ItemInteractionState<TRow = unknown, TItemData = unknown> {
  readonly periods: readonly CalendarPeriod[];
  readonly rows: readonly TRow[];
  readonly getRowId: (row: TRow) => string;
  readonly canItemMove?: (context: ItemMoveContext<TRow, TItemData>) => boolean;
  readonly onItemMove?: (context: ItemMoveContext<TRow, TItemData>) => void | Promise<void>;
  readonly onItemResize?: (context: ItemResizeContext<TRow, TItemData>) => void | Promise<void>;
}

export interface ItemEnvironment {
  viewportRef: RefObject<HTMLElement | null>;
  periodWidth: number;
  coveredLeftWidth: number;
  dragEdgeSize: number;
  dragScrollSpeed: number;
  onPointerSessionRequest: StartPointerSession;
  onClickSuppressionRequest: () => void;
  isClickSuppressed: () => boolean;
}

/** Placement and interaction wiring passed directly from Row to Item. */
export interface ItemPlacement<TRow = unknown, TItemData = unknown> {
  layout: ItemLayout;
  target: CalendarItemContext<TRow, TItemData>;
  stateRef: Readonly<MutableRefObject<ItemInteractionState<TRow, TItemData>>>;
  movable: boolean;
  resizable: boolean;
  environment: ItemEnvironment;
  onSelect: () => void;
  onActivate: () => void;
}

export interface TimelineCalendarContextValue<TRow = unknown, TItemData = unknown> {
  gridColumns: string;
  rowHeight: number;
  leadingPeriodWidth: number;
  periods: readonly CalendarPeriod[];
  formatPeriodLabel: (period: CalendarPeriod) => string;
  today: string;

  rowHeader: ReactNode;
  getRowId: (row: TRow) => string;
  renderRow: (context: RenderRowContext<TRow>) => ReactNode;
  selectedRowId?: string | null;
  onRowSelect?: (row: TRow, source?: 'row' | 'item') => void;
  canActivateRowCells?: (row: TRow) => boolean;

  getItemId: (item: TItemData) => string;
  getItemRange: (item: TItemData) => ItemRange;
  getItem: (context: CalendarItemContext<TRow, TItemData>) => CalendarItem;
  getItemCapabilities?: (context: CalendarItemContext<TRow, TItemData>) => ItemCapabilities;

  itemEnvironment: ItemEnvironment;
  itemState: Readonly<MutableRefObject<ItemInteractionState<TRow, TItemData>>>;
  onItemActivate?: (context: CalendarItemContext<TRow, TItemData>) => void;
  onItemMove?: (context: ItemMoveContext<TRow, TItemData>) => void | Promise<void>;
  onItemResize?: (context: ItemResizeContext<TRow, TItemData>) => void | Promise<void>;
  onCellActivate?: (context: CalendarCellContext<TRow, TItemData>) => void;
}

export const TimelineCalendarContext = createContext<TimelineCalendarContextValue | null>(null);

/** Reads shared TimelineCalendar configuration inside Grid and Row. */
export function useTimelineCalendarContext<TRow, TItemData>(): TimelineCalendarContextValue<TRow, TItemData> {
  const context = useContext(TimelineCalendarContext);
  if (!context) throw new Error('TimelineCalendar subcomponents must render inside TimelineCalendar.');
  return context as TimelineCalendarContextValue<TRow, TItemData>;
}
