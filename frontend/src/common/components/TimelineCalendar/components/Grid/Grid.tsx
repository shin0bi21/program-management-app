import { useTimelineCalendarContext, type CalendarRecord } from '../../calendarContext';
import Row from '../Row/Row';

interface GridProps {
  rows: readonly CalendarRecord[];
  firstRowIndex: number;
  items: Record<string, readonly CalendarRecord[] | undefined>;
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
 * @param props.items - Records keyed by row.id; missing entries render an empty row.
 * @example With firstRowIndex = 4, two visible staff rows receive indices 4 and 5;
 * at rowHeight = 92, topSpacerHeight = 368 reserves the four preceding rows.
 */
export default function Grid({
  rows,
  firstRowIndex,
  items,
  selectedRowId,
  selectedItemId,
  topSpacerHeight,
  bottomSpacerHeight,
}: GridProps) {
  const {
    gridColumns,
    leadingPeriodWidth,
    periods,
    formatPeriodLabel,
    today,
    rowHeader,
  } = useTimelineCalendarContext();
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
        const rowItems = items[row.id] ?? EMPTY_ITEMS;
        const rowSelectedItemId = selectedItemId != null
          && rowItems.some(item => item.id === selectedItemId)
          ? selectedItemId
          : null;
        return (
          <Row
            key={row.id}
            row={row}
            rowIndex={firstRowIndex + visibleIndex}
            items={rowItems}
            selected={selectedRowId === row.id}
            selectedItemId={rowSelectedItemId}
          />
        );
      })}
      <div style={{ height: bottomSpacerHeight }} aria-hidden="true" />
    </>
  );
}
