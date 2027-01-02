import { z } from 'zod';

const isoDateSchema = z.iso.date();

/**
 * Accepts real Gregorian dates in years 0001–9999 using the canonical date-only shape.
 * @param value - Calendar date to validate without timezone interpretation.
 * @example isCalendarDate('2026-02-30') // false
 */
function isCalendarDate(value: string) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  return isoDateSchema.safeParse(value).success;
}

/**
 * Builds validation for a required calendar date with field-specific messages.
 * @param label - Field name shown in validation errors.
 * @example calendarDateSchema('Work date').parse('2026-11-10') // '2026-11-10'
 */
export function calendarDateSchema(label = 'Date') {
  return z.string()
    .min(1, `${label} is required`)
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} must use YYYY-MM-DD`)
    .refine(isCalendarDate, `${label} must be a valid calendar date`);
}

/** A 24-hour wall-clock time without seconds or timezone. */
export const clockTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must use HH:mm');

/**
 * Adds the start/end order check to a calendar query schema; equal dates are allowed.
 * @param schema - Zod schema carrying required `start` and `end` date strings.
 * @example withCalendarRange(sessionFiltersSchema.extend({ start, end }))
 */
export function withCalendarRange<T extends z.ZodType<{ start: string; end: string }>>(schema: T) {
  return schema.refine(range => range.start <= range.end, {
    message: 'Start date must be on or before end date',
    path: ['end'],
  });
}
