import { Intl as TemporalIntl, Temporal } from 'temporal-polyfill';

const shortDateFormatter = new TemporalIntl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'America/Toronto',
});

const shortDateNoYearFormatter = new TemporalIntl.DateTimeFormat('en-CA', {
  month: 'short',
  day: 'numeric',
  timeZone: 'America/Toronto',
});

/**
 * Formats an hour duration with up to two decimal places and its unit.
 * @param hours - Recorded duration in hours.
 * @example formatHours(1.5) // '1.5 hours'
 */
export function formatHours(hours: number) {
  const value = hours.toLocaleString('en-CA', { maximumFractionDigits: 2 });
  return `${value} ${hours === 1 ? 'hour' : 'hours'}`;
}

/**
 * Formats business dates directly and event timestamps on the program's Eastern date.
 * @param value - YYYY-MM-DD business date, timestamp, epoch milliseconds, or Date.
 * @example formatShortDate('2026-07-01') // 'Jul 1, 2026'
 */
export function formatShortDate(value: string | number | Date) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return shortDateFormatter.format(Temporal.PlainDate.from(value));
  }
  return shortDateFormatter.format(value instanceof Date ? value : new Date(value));
}

/**
 * Formats an inclusive business-date range without years, collapsing repeated month labels.
 * @param start - First YYYY-MM-DD date in the range.
 * @param end - Last YYYY-MM-DD date, on or after start.
 * @example formatShortDateRange('2026-07-29', '2026-08-11') // 'Jul 29 – Aug 11'
 * @example formatShortDateRange('2026-08-02', '2026-08-15') // 'Aug 2 – 15'
 */
export function formatShortDateRange(start: string, end: string) {
  const startDate = Temporal.PlainDate.from(start);
  const endDate = Temporal.PlainDate.from(end);
  if (startDate.year === endDate.year && startDate.month === endDate.month) {
    return `${shortDateNoYearFormatter.format(startDate)} – ${endDate.day}`;
  }
  return `${shortDateNoYearFormatter.format(startDate)} – ${shortDateNoYearFormatter.format(endDate)}`;
}

/**
 * Returns the local calendar date with an optional whole-day offset.
 * @param dayOffset - Calendar days from today; negative values select earlier dates.
 * @example getDate(-1) // yesterday's YYYY-MM-DD date
 */
export function getDate(dayOffset = 0) {
  return Temporal.Now.plainDateISO().add({ days: dayOffset }).toString();
}

/** Checks for a real YYYY-MM-DD date in years 0001–9999. @example isDateKey('2026-02-30') // false */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  if (value.startsWith('0000-')) return false;
  try {
    Temporal.PlainDate.from(value);
    return true;
  } catch {
    return false;
  }
}
