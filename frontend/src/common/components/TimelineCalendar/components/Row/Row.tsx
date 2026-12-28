import { memo } from 'react';
import {
  useTimelineCalendarContext,
  type CalendarRecord,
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

interface RowProps {
  row: CalendarRecord;
  rowIndex: number;
  items: readonly CalendarRecord[];
  selected?: boolean;
  selectedItemId?: string | null;
}

/**
 * Displays one resource's date cells and items, stacking overlapping items in separate lanes.
 * @example A two-day item renders once across two columns and appears in both cell contexts.
 */
const Row = memo(function Row({
  row,
  rowIndex,
  items,
  selected = false,
  selectedItemId = null,
}: RowProps) {
  const calendar = useTimelineCalendarContext();
  const {
    periods, leadingPeriodWidth, gridColumns, rowHeight,
    renderRow, rowSelectable, canActivateRowCells, cellsActivatable,
    getItemRange, itemState,
  } = calendar;
  const rowId = row.id;
  const cellActivate = cellsActivatable && canActivateRowCells?.(row) !== false
    ? (context: CalendarCellContext<CalendarRecord, CalendarRecord>) => itemState.current.onCellActivate?.(context)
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
          {rowItems.map(({ id, item, placement }) => (
            <Item
              key={id}
              id={id}
              placement={placement}
              {...item}
              selected={item.selected || id === selectedItemId}
            />
          ))}
        </div>
      )}
    </div>
  );
});

export default Row;

function buildCellContexts(
  row: CalendarRecord,
  rowIndex: number,
  periods: readonly CalendarPeriod[],
  positionedItems: readonly PositionedItem<CalendarRecord>[],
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

function buildRowItems(
  positionedItems: readonly PositionedItem<CalendarRecord>[],
  row: CalendarRecord,
  rowId: string,
  calendar: TimelineCalendarContextValue,
  onSelect: () => void,
) {
  const {
    periods, rowHeight, getItem,
    itemsMovable, itemsResizable, itemEnvironment, itemState,
  } = calendar;

  return positionedItems.map(positionedItem => {
    const { item, range, startIndex, endIndex, laneCount } = positionedItem;
    const context: CalendarItemContext<CalendarRecord, CalendarRecord> = { row, data: item, range };
    const itemContent = getItem(context);
    const startsInWindow = range.start === periods[startIndex].key;
    const endsInWindow = range.end === periods[endIndex].key;
    const density = getItemDensity(laneCount);

    const placement: ItemPlacement = {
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
      movable: itemsMovable && Boolean(itemContent.draggable),
      resizable: itemsResizable && Boolean(itemContent.resizable),
      environment: itemEnvironment,
      onSelect,
      onActivate: () => itemState.current.onItemActivate?.(context),
    };

    return { id: item.id, item: itemContent, placement };
  });
}

function getItemStyle(
  { startIndex, endIndex, lane, laneCount }: PositionedItem<CalendarRecord>,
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
