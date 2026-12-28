import { createContext, useContext, type CSSProperties, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import type { ItemDensity } from './components/Row/utils/itemPosition';
import type { StartPointerSession } from './hooks/usePointerSession/usePointerSession';
import type {
  CalendarCellContext,
  CalendarItem,
  CalendarItemContext,
  CalendarPeriod,
  ItemMoveContext,
  ItemRange,
  ItemResizeContext,
  RenderRowContext,
} from './types';

export interface CalendarRecord {
  id: string;
}

export interface ItemLayout {
  rowId: string;
  style: CSSProperties;
  density: ItemDensity;
  hideSummary: boolean;
  startsInWindow: boolean;
  endsInWindow: boolean;
}

export interface ItemInteractionState {
  readonly periods: readonly CalendarPeriod[];
  readonly rows: readonly CalendarRecord[];
  readonly onRowSelect?: (row: CalendarRecord, source?: 'row' | 'item') => void;
  readonly onItemActivate?: (context: CalendarItemContext<CalendarRecord, CalendarRecord>) => void;
  readonly onCellActivate?: (context: CalendarCellContext<CalendarRecord, CalendarRecord>) => void;
  readonly canItemMove?: (context: ItemMoveContext<CalendarRecord, CalendarRecord>) => boolean;
  readonly onItemMove?: (context: ItemMoveContext<CalendarRecord, CalendarRecord>) => void | Promise<void>;
  readonly onItemResize?: (context: ItemResizeContext<CalendarRecord, CalendarRecord>) => void | Promise<void>;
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
  movable: boolean;
  resizable: boolean;
  environment: ItemEnvironment;
  onSelect: () => void;
  onActivate: () => void;
}

export interface TimelineCalendarContextValue {
  gridColumns: string;
  rowHeight: number;
  leadingPeriodWidth: number;
  periods: readonly CalendarPeriod[];
  formatPeriodLabel: (period: CalendarPeriod) => string;
  today: string;

  rowHeader: ReactNode;
  renderRow: (context: RenderRowContext<CalendarRecord>) => ReactNode;
  rowSelectable: boolean;
  canActivateRowCells?: (row: CalendarRecord) => boolean;
  cellsActivatable: boolean;

  getItemRange: (item: CalendarRecord) => ItemRange;
  getItem: (context: CalendarItemContext<CalendarRecord, CalendarRecord>) => CalendarItem;
  itemsMovable: boolean;
  itemsResizable: boolean;

  itemEnvironment: ItemEnvironment;
  itemState: Readonly<MutableRefObject<ItemInteractionState>>;
}

export const TimelineCalendarContext = createContext<TimelineCalendarContextValue | null>(null);

/** Reads shared TimelineCalendar configuration inside Grid and Row. */
export function useTimelineCalendarContext(): TimelineCalendarContextValue {
  const context = useContext(TimelineCalendarContext);
  if (!context) throw new Error('TimelineCalendar subcomponents must render inside TimelineCalendar.');
  return context;
}
