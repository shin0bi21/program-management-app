import { Temporal } from 'temporal-polyfill';

/** Shifts a business date by calendar days. @example addDays('2026-08-19', 1) // '2026-08-20' */
export function addDays(value: string, amount: number) {
  return Temporal.PlainDate.from(value).add({ days: amount }).toString();
}

/** Builds a date-only column with an exclusive end date. @example buildDayPeriod('2026-08-19') // ends August 20 */
export function buildDayPeriod(start: string) {
  return { key: start, start, end: addDays(start, 1) };
}

/** Builds a date-only window centered on the supplied day. @example buildInitialDayPeriods('2026-08-19', 3) // August 18–20 */
export function buildInitialDayPeriods(center: string, count: number) {
  const first = addDays(center, -Math.floor(count / 2));
  return Array.from({ length: count }, (_, index) => buildDayPeriod(addDays(first, index)));
}
