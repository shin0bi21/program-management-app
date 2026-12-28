import { useTimelineCalendarContext } from '../../calendarContext';
import type { CalendarRecord } from '../../types';
import Row from '../Row/Row';

interface GridProps {
  rows: readonly CalendarRecord[];
  records: Record<string, readonly CalendarRecord[] | undefined>;
  selectedRowId?: string | null;
  selectedItemId?: string | null;
  topSpacerHeight: number;
  bottomSpacerHeight: number;
}

const EMPTY_RECORDS = [] as const;

/**
 * Displays the visible date headers and resource rows, keeping space for offscreen content.
 * Layout widths and heights are in pixels.
 * @param props.rows - Resource rows near the viewport.
 * @param props.records - Source records keyed by row.id; missing entries render an empty row.
 * @example At rowHeight = 92, topSpacerHeight = 368 reserves the four rows above the first visible one.
 */
export default function Grid({
  rows,
  records,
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
      {rows.map(row => {
        const rowRecords = records[row.id] ?? EMPTY_RECORDS;

        return (
          <Row
            key={row.id}
            row={row}
            records={rowRecords}
            selected={selectedRowId === row.id}
            // Null unless this row holds the selected item, so other memoized rows skip the change.
            selectedItemId={rowRecords.find(record => record.id === selectedItemId)?.id ?? null}
          />
        );
      })}
      <div style={{ height: bottomSpacerHeight }} aria-hidden="true" />
    </>
  );
}
