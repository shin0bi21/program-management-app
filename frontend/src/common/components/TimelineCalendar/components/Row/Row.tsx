import { memo, useMemo, type ReactNode } from 'react';
import Cell from '../Cell/Cell';
import Item from '../Item/Item';
import {
  ROW_HEIGHT,
  type CalendarCellContext,
  type CalendarItem,
  type CalendarItemContext,
  type CalendarPeriod,
  type CalendarRecord,
  type RenderRowContext,
} from '../../types';
import { getItemDensity, positionItems, type ItemDensity, type PositionedItem } from './utils/itemPosition';

const HIDE_ITEM_SUMMARIES_AT = 8;
const ITEM_SPACING = {
  normal: { padding: 8, gap: 4 },
  compact: { padding: 6, gap: 4 },
  dense: { padding: 4, gap: 4 },
};

type RowItem = CalendarItemContext<CalendarRecord, CalendarRecord>;

/** Page callbacks use method syntax so pages' narrower row and record types are assignable without casts. */
interface RowProps {
  // Row data and selection
  row: CalendarRecord;
  records: readonly CalendarRecord[];
  selected: boolean;
  selectedItemId: string | null;

  // Visible dates and columns
  periods: readonly CalendarPeriod[];
  gridColumns: string;
  leadingPeriodWidth: number;

  // Rendering
  renderRow(context: RenderRowContext<CalendarRecord>): ReactNode;
  getItem(record: CalendarRecord, row: CalendarRecord): CalendarItem;

  // Selection and activation
  rowSelectable: boolean;
  onRowSelect?(row: CalendarRecord, source: 'row' | 'item'): void;
  onItemActivate?(target: RowItem): void;
  cellsActivatable: boolean;
  canActivateRowCells?(row: CalendarRecord): boolean;
  onCellActivate?(context: CalendarCellContext<CalendarRecord>): void;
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
  periods,
  gridColumns,
  leadingPeriodWidth,
  renderRow,
  getItem,
  rowSelectable,
  onRowSelect,
  onItemActivate,
  cellsActivatable,
  canActivateRowCells,
  onCellActivate,
}: RowProps) {
  const cellActivate = cellsActivatable && canActivateRowCells?.(row) !== false
    ? onCellActivate
    : undefined;

  const selectRow = () => {
    if (!selected) onRowSelect?.(row, 'item');
  };

  const rowItems = useMemo(
    () => records.map((record): RowItem => ({ row, record, item: getItem(record, row) })),
    [records, row, getItem],
  );
  const positionedItems = positionItems(rowItems, periods);
  const rowStyle = { gridTemplateColumns: gridColumns, height: ROW_HEIGHT };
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
            onClick={() => onRowSelect?.(row, 'row')}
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
      {positionedItems.length > 0 && (
        <div className="item-layer" style={itemLayerStyle}>
          {positionedItems.map(position => {
            const { target, startIndex, endIndex, laneCount } = position;
            const { item } = target;
            const density = getItemDensity(laneCount);

            return (
              <Item
                key={item.id}
                {...item}
                selected={item.id === selectedItemId}
                layout={{
                  density,
                  style: getItemStyle(position, density),
                  hideSummary: laneCount >= HIDE_ITEM_SUMMARIES_AT,
                  startsInWindow: item.start === periods[startIndex].key,
                  endsInWindow: item.end === periods[endIndex].key,
                }}
                onSelect={selectRow}
                onActivate={() => onItemActivate?.(target)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
});

export default Row;

/**
 * Fits an item into its row lane and spans the visible date columns it occupies.
 * @example An item in the first visible period starts at grid line 3, after the header and spacer.
 */
function getItemStyle(
  { startIndex, endIndex, lane, laneCount }: PositionedItem<RowItem>,
  density: ItemDensity,
) {
  const { padding, gap } = ITEM_SPACING[density];
  let height = 26;

  if (density !== 'normal') {
    const totalPadding = padding * 2;
    const totalGaps = gap * (laneCount - 1);
    const availableHeight = ROW_HEIGHT - totalPadding - totalGaps;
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
