import {
  useTimelineCalendarContext,
  type ItemPlacement,
  type TimelineCalendarContextValue,
} from '../../calendarContext';
import Cell from '../Cell/Cell';
import Item from '../Item/Item';
import type { CalendarItemContext, CalendarPeriod } from '../../types';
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
}

/**
 * Displays one resource's date cells and items, stacking overlapping items in separate lanes.
 * @example A two-day item renders once across two columns and appears in both cell contexts.
 */
export default function Row<TRow, TItemData>({
  row,
  rowId,
  rowIndex,
  items,
}: RowProps<TRow, TItemData>) {
  const calendar = useTimelineCalendarContext<TRow, TItemData>();
  const {
    periods, leadingPeriodWidth, gridColumns, rowHeight,
    renderRow, selectedRowId, onRowSelect, canActivateRowCells,
    getItemRange, getItem, onCellActivate,
  } = calendar;
  const selected = selectedRowId === rowId;
  const cellActivate = canActivateRowCells?.(row) === false ? undefined : onCellActivate;

  const selectRow = () => {
    if (!selected) onRowSelect?.(row, 'item');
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
        {onRowSelect ? (
          <button
            type="button"
            className="row-select"
            aria-pressed={selected}
            onClick={() => onRowSelect?.(row, 'row')}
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
          {rowItems.map(({ id, context, placement }) => (
            <Item key={id} id={id} placement={placement as ItemPlacement} {...getItem(context)} />
          ))}
        </div>
      )}
    </div>
  );
}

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
    itemEnvironment, itemState,
    onItemActivate, onItemMove, onItemResize,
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
      movable: Boolean(onItemMove) && (capabilities?.draggable ?? false),
      resizable: Boolean(onItemResize) && (capabilities?.resizable ?? false),
      environment: itemEnvironment,
      onSelect,
      onActivate: () => onItemActivate?.(context),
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
