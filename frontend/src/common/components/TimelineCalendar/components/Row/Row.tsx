import { memo, type ReactNode } from 'react';
import {
  useTimelineCalendarContext,
  type ItemPlacement,
  type TimelineCalendarContextValue,
} from '../../calendarContext';
import Cell from '../Cell/Cell';
import Item from '../Item/Item';
import type { CalendarCellContext, CalendarItemContext, CalendarPeriod } from '../../types';
import { getItemDensity, positionItems, type ItemDensity, type PositionedItem } from './utils/itemPosition';

const HIDE_ITEM_SUMMARIES_AT = 8;
const ITEM_SPACING = {
  normal: { padding: 8, gap: 4 },
  compact: { padding: 6, gap: 4 },
  dense: { padding: 4, gap: 4 },
};

interface RowProps<TRow, TItemData> {
  row: TRow;
  rowId: string;
  rowIndex: number;
  items: readonly TItemData[];
  selected?: boolean;
  selectedItemId?: string | null;
}

/**
 * Displays one resource's date cells and items, stacking overlapping items in separate lanes.
 * @example A two-day item renders once across two columns and appears in both cell contexts.
 */
const Row = memo(function Row<TRow, TItemData>({
  row,
  rowId,
  rowIndex,
  items,
  selected = false,
  selectedItemId = null,
}: RowProps<TRow, TItemData>) {
  const calendar = useTimelineCalendarContext<TRow, TItemData>();
  const {
    periods, leadingPeriodWidth, gridColumns, rowHeight,
    renderRow, rowSelectable, canActivateRowCells, cellsActivatable,
    getItemRange, getItem, itemState,
  } = calendar;
  const cellActivate = cellsActivatable && canActivateRowCells?.(row) !== false
    ? (context: CalendarCellContext<TRow, TItemData>) => itemState.current.onCellActivate?.(context)
    : undefined;

  const selectRow = () => {
    if (!selected) itemState.current.onRowSelect?.(row, 'item');
  };

  const positionedItems = positionItems(items, periods, getItemRange);
  const cells = buildCellContexts(row, rowIndex, periods, positionedItems);
  const rowItems = buildRowItems(positionedItems, row, rowId, calendar, selectRow);
  const rowStyle = { gridTemplateColumns: gridColumns, height: rowHeight };
  const itemLayerStyle = { gridTemplateColumns: gridColumns };
  const leadingPeriodStyle = { width: leadingPeriodWidth };

  return (
    <div
      className={`row${selected ? ' selected' : ''}`}
      data-row-id={rowId}
      role="row"
      style={rowStyle}
    >
      <div className="row-header" role="rowheader">
        {rowSelectable ? (
          <button
            type="button"
            className="row-select"
            aria-pressed={selected}
            onClick={() => itemState.current.onRowSelect?.(row, 'row')}
          >
            {renderRow({ row, index: rowIndex })}
          </button>
        ) : renderRow({ row, index: rowIndex })}
      </div>
      <div style={leadingPeriodStyle} aria-hidden="true" />
      {cells.map(context => (
        <Cell
          key={context.period.key}
          context={context}
          rowId={rowId}
          onCellActivate={cellActivate}
        />
      ))}
      {rowItems.length > 0 && (
        <div className="item-layer" style={itemLayerStyle}>
          {rowItems.map(({ id, context, placement }) => {
            const item = getItem(context);
            return (
              <Item
                key={id}
                id={id}
                placement={placement as ItemPlacement}
                {...item}
                selected={item.selected || id === selectedItemId}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}) as <TRow, TItemData>(props: RowProps<TRow, TItemData>) => ReactNode;

export default Row;

function buildCellContexts<TRow, TItemData>(
  row: TRow,
  rowIndex: number,
  periods: readonly CalendarPeriod[],
  positionedItems: readonly PositionedItem<TItemData>[],
) {
  return periods.map((period, periodIndex) => ({
    row,
    rowIndex,
    period,
    items: positionedItems
      .filter(item => item.startIndex <= periodIndex && item.endIndex >= periodIndex)
      .map(item => item.item),
  }));
}

function buildRowItems<TRow, TItemData>(
  positionedItems: readonly PositionedItem<TItemData>[],
  row: TRow,
  rowId: string,
  calendar: TimelineCalendarContextValue<TRow, TItemData>,
  onSelect: () => void,
) {
  const {
    periods, rowHeight,
    getItemId, getItemCapabilities,
    itemsMovable, itemsResizable, itemEnvironment, itemState,
  } = calendar;

  return positionedItems.map(positionedItem => {
    const { item, range, startIndex, endIndex, laneCount } = positionedItem;
    const id = getItemId(item);
    const context: CalendarItemContext<TRow, TItemData> = { row, data: item, range };
    const capabilities = getItemCapabilities?.(context);
    const startsInWindow = range.start === periods[startIndex].key;
    const endsInWindow = range.end === periods[endIndex].key;
    const density = getItemDensity(laneCount);

    const placement: ItemPlacement<TRow, TItemData> = {
      target: context,
      stateRef: itemState,
      layout: {
        rowId,
        style: getItemStyle(positionedItem, density, rowHeight),
        density,
        hideSummary: laneCount >= HIDE_ITEM_SUMMARIES_AT,
        startsInWindow,
        endsInWindow,
      },
      movable: itemsMovable && (capabilities?.draggable ?? false),
      resizable: itemsResizable && (capabilities?.resizable ?? false),
      environment: itemEnvironment,
      onSelect,
      onActivate: () => itemState.current.onItemActivate?.(context),
    };

    return { id, context, placement };
  });
}

function getItemStyle<TItemData>(
  { startIndex, endIndex, lane, laneCount }: PositionedItem<TItemData>,
  density: ItemDensity,
  rowHeight: number,
) {
  const { padding, gap } = ITEM_SPACING[density];
  let height = 26;

  if (density !== 'normal') {
    const totalPadding = padding * 2;
    const totalGaps = gap * (laneCount - 1);
    const availableHeight = rowHeight - totalPadding - totalGaps;
    height = availableHeight / laneCount;
  }

  const top = padding + lane * (height + gap);

  // The header and leading spacer occupy two columns; the ending grid line is exclusive.
  return {
    gridColumn: `${startIndex + 3} / ${endIndex + 4}`,
    gridRow: 1,
    top,
    height,
  };
}
