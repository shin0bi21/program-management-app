import { createContext, useContext, type CSSProperties, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import type { ItemDensity } from './components/Row/utils/itemPosition';
import type { StartPointerSession } from './hooks/usePointerSession/usePointerSession';
import type {
  CalendarCellContext,
  CalendarItem,
  CalendarItemContext,
  CalendarPeriod,
  CalendarRecord,
  ItemMoveContext,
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

/**
 * Latest committed rows, periods, and page handlers, read at event time.
 * Handlers use method syntax so pages' narrower row and record types are assignable without casts.
 */
export interface ItemInteractionState {
  readonly periods: readonly CalendarPeriod[];
  readonly rows: readonly CalendarRecord[];
  onRowSelect?(row: CalendarRecord, source?: 'row' | 'item'): void;
  onItemActivate?(context: CalendarItemContext<CalendarRecord, CalendarRecord>): void;
  onCellActivate?(context: CalendarCellContext<CalendarRecord>): void;
  canItemMove?(context: ItemMoveContext<CalendarRecord, CalendarRecord>): boolean;
  onItemMove?(context: ItemMoveContext<CalendarRecord, CalendarRecord>): void | Promise<void>;
  onItemResize?(context: ItemResizeContext<CalendarRecord, CalendarRecord>): void | Promise<void>;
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
export interface ItemPlacement {
  layout: ItemLayout;
  target: CalendarItemContext<CalendarRecord, CalendarRecord>;
  stateRef: Readonly<MutableRefObject<ItemInteractionState>>;
  environment: ItemEnvironment;
  onSelect: () => void;
  onActivate: () => void;
}

/** Shared render configuration; page callbacks use method syntax for the same reason as ItemInteractionState. */
export interface TimelineCalendarContextValue {
  gridColumns: string;
  rowHeight: number;
  leadingPeriodWidth: number;
  periods: readonly CalendarPeriod[];
  formatPeriodLabel: (period: CalendarPeriod) => string;
  today: string;

  rowHeader: ReactNode;
  renderRow(context: RenderRowContext<CalendarRecord>): ReactNode;
  rowSelectable: boolean;
  canActivateRowCells?(row: CalendarRecord): boolean;
  cellsActivatable: boolean;

  getItem(record: CalendarRecord, row: CalendarRecord): CalendarItem;

  itemEnvironment: ItemEnvironment;
  stateRef: Readonly<MutableRefObject<ItemInteractionState>>;
}

export const TimelineCalendarContext = createContext<TimelineCalendarContextValue | null>(null);

/** Reads shared TimelineCalendar configuration inside Grid and Row. */
export function useTimelineCalendarContext(): TimelineCalendarContextValue {
  const context = useContext(TimelineCalendarContext);
  if (!context) throw new Error('TimelineCalendar subcomponents must render inside TimelineCalendar.');
  return context;
}
