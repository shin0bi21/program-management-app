import type { ReactNode } from 'react';
import { Temporal } from 'temporal-polyfill';
import type { CalendarPeriod } from '../../types';

interface GridHeaderProps {
  gridColumns: string;
  leadingPeriodWidth: number;
  periods: readonly CalendarPeriod[];
  today: string;
  rowHeader: ReactNode;
}

/**
 * Displays the corner heading and the visible day headings, highlighting today.
 * @example On August 19, the "Wed, Aug 19" heading is highlighted.
 */
export default function GridHeader({ gridColumns, leadingPeriodWidth, periods, today, rowHeader }: GridHeaderProps) {
  const currentPeriodKey = periods.find(period => today >= period.start && today < period.end)?.key;

  return (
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
  );
}

/** Formats a day column's heading. @example formatPeriodLabel(buildDayPeriod('2026-08-19')) // 'Wed, Aug 19' */
function formatPeriodLabel(period: CalendarPeriod) {
  return Temporal.PlainDate.from(period.start).toLocaleString('en-CA', {
    weekday: 'short', month: 'short', day: 'numeric',
  });
}
