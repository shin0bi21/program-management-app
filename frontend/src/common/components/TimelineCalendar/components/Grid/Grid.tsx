import { useTimelineCalendarContext } from '../../calendarContext';
import Row from '../Row/Row';

interface GridProps<TRow, TItemData> {
  rows: readonly TRow[];
  firstRowIndex: number;
  items: Record<string, readonly TItemData[] | undefined>;
  selectedRowId?: string | null;
  selectedItemId?: string | null;
  topSpacerHeight: number;
  bottomSpacerHeight: number;
}

const EMPTY_ITEMS = [] as const;

/**
 * Displays the visible date headers and resource rows, keeping space for offscreen content.
 * Layout widths and heights are in pixels; firstRowIndex is the slice's zero-based offset in all rows.
 * @param props.rows - Resource slice whose original indices reach row renderers and cell contexts.
 * @param props.items - Records keyed by getRowId; missing entries render an empty row.
 * @example With firstRowIndex = 4, two visible staff rows receive indices 4 and 5;
 * at rowHeight = 92, topSpacerHeight = 368 reserves the four preceding rows.
 */
export default function Grid<TRow, TItemData>({
  rows,
  firstRowIndex,
  items,
  selectedRowId,
  selectedItemId,
  topSpacerHeight,
  bottomSpacerHeight,
}: GridProps<TRow, TItemData>) {
  const {
    gridColumns,
    leadingPeriodWidth,
    periods,
    formatPeriodLabel,
    today,
    rowHeader,
    getRowId,
    getItemId,
  } = useTimelineCalendarContext<TRow, TItemData>();
  const currentPeriodKey = periods.find(period => today >= period.start && today < period.end)?.key;

  return (
    <>
      <div className="grid-header" role="row" style={{ gridTemplateColumns: gridColumns }}>
        <div className="corner" role="columnheader">{rowHeader}</div>
        <div style={{ width: leadingPeriodWidth }} aria-hidden="true" />
        {periods.map(period => (
          <div
            key={period.key}
            className={`period${period.key === currentPeriodKey ? ' today' : ''}`}
            data-period-key={period.key}
            role="columnheader"
          >
            <span>{formatPeriodLabel(period)}</span>
          </div>
        ))}
      </div>

      <div style={{ height: topSpacerHeight }} aria-hidden="true" />
      {rows.map((row, visibleIndex) => {
        const rowId = getRowId(row);
        const rowItems = items[rowId] ?? EMPTY_ITEMS;
        const rowSelectedItemId = selectedItemId != null
          && rowItems.some(item => getItemId(item) === selectedItemId)
          ? selectedItemId
          : null;
        return (
          <Row
            key={rowId}
            row={row}
            rowId={rowId}
            rowIndex={firstRowIndex + visibleIndex}
            items={rowItems}
            selected={selectedRowId === rowId}
            selectedItemId={rowSelectedItemId}
          />
        );
      })}
      <div style={{ height: bottomSpacerHeight }} aria-hidden="true" />
    </>
  );
}
