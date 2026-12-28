import { memo, useMemo } from 'react';
import {
  useTimelineCalendarContext,
  type ItemPlacement,
  type TimelineCalendarContextValue,
} from '../../calendarContext';
import Cell from '../Cell/Cell';
import Item from '../Item/Item';
import type { CalendarCellContext, CalendarItemContext, CalendarRecord } from '../../types';
import { getItemDensity, positionItems, type ItemDensity, type PositionedItem } from './utils/itemPosition';

const HIDE_ITEM_SUMMARIES_AT = 8;
const ITEM_SPACING = {
  normal: { padding: 8, gap: 4 },
  compact: { padding: 6, gap: 4 },
  dense: { padding: 4, gap: 4 },
};

type RowItem = CalendarItemContext<CalendarRecord, CalendarRecord>;

interface RowProps {
  row: CalendarRecord;
  records: readonly CalendarRecord[];
  selected: boolean;
  selectedItemId: string | null;
}

/**
 * Displays one resource's date cells and items, stacking overlapping items in separate lanes.
 * Records become calendar items once and are rebuilt only when the row, its records, or getItem change.
 * @example A two-day item renders once across two columns.
 */
const Row = memo(function Row({
  row,
  records,
  selected,
  selectedItemId,
}: RowProps) {
  const calendar = useTimelineCalendarContext();
  const {
    periods, leadingPeriodWidth, gridColumns, rowHeight,
    renderRow, rowSelectable, canActivateRowCells, cellsActivatable,
    getItem, stateRef,
  } = calendar;
  const cellActivate = cellsActivatable && canActivateRowCells?.(row) !== false
    ? (context: CalendarCellContext<CalendarRecord>) => stateRef.current.onCellActivate?.(context)
    : undefined;

  const selectRow = () => {
    if (!selected) stateRef.current.onRowSelect?.(row, 'item');
  };

  const rowItems = useMemo(
    () => records.map((record): RowItem => ({ row, record, item: getItem(record, row) })),
    [records, row, getItem],
  );
  const placements = buildItemPlacements(positionItems(rowItems, periods), calendar, selectRow);
  const rowStyle = { gridTemplateColumns: gridColumns, height: rowHeight };
  const itemLayerStyle = { gridTemplateColumns: gridColumns };
  const leadingPeriodStyle = { width: leadingPeriodWidth };

  return (
    <div
      className={`row${selected ? ' selected' : ''}`}
      data-row-id={row.id}
      role="row"
      style={rowStyle}
    >
      <div className="row-header" role="rowheader">
        {rowSelectable ? (
          <button
            type="button"
            className="row-select"
            aria-pressed={selected}
            onClick={() => stateRef.current.onRowSelect?.(row, 'row')}
          >
            {renderRow({ row })}
          </button>
        ) : renderRow({ row })}
      </div>
      <div style={leadingPeriodStyle} aria-hidden="true" />
      {periods.map(period => (
        <Cell
          key={period.key}
          context={{ row, period }}
          onCellActivate={cellActivate}
        />
      ))}
      {placements.length > 0 && (
        <div className="item-layer" style={itemLayerStyle}>
          {placements.map(placement => {
            const { item } = placement.target;

            return <Item key={item.id} {...item} placement={placement} selected={item.id === selectedItemId} />;
          })}
        </div>
      )}
    </div>
  );
});

export default Row;

/**
 * Builds each positioned item's layout and interaction wiring.
 * @param onSelect - Selects the owning row when one of its items is clicked.
 * @example An item starting before the first visible period gets startsInWindow false.
 */
function buildItemPlacements(
  positionedItems: readonly PositionedItem<RowItem>[],
  { periods, rowHeight, itemEnvironment, stateRef }: TimelineCalendarContextValue,
  onSelect: () => void,
) {
  return positionedItems.map((positionedItem): ItemPlacement => {
    const { target, startIndex, endIndex, laneCount } = positionedItem;
    const density = getItemDensity(laneCount);

    return {
      target,
      stateRef,
      layout: {
        rowId: target.row.id,
        style: getItemStyle(positionedItem, density, rowHeight),
        density,
        hideSummary: laneCount >= HIDE_ITEM_SUMMARIES_AT,
        startsInWindow: target.item.start === periods[startIndex].key,
        endsInWindow: target.item.end === periods[endIndex].key,
      },
      environment: itemEnvironment,
      onSelect,
      onActivate: () => stateRef.current.onItemActivate?.(target),
    };
  });
}

function getItemStyle(
  { startIndex, endIndex, lane, laneCount }: PositionedItem<RowItem>,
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
