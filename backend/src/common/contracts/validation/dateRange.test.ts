import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { hoursCalendarQuerySchema } from '../../../features/staff/hours/calendar/contracts/hoursCalendar.schemas.ts';
import { hoursTableQuerySchema } from '../../../features/staff/hours/table/contracts/hoursTable.schemas.ts';
import { taskCalendarQuerySchema } from '../../../features/staff/tasks/calendar/contracts/taskCalendar.schemas.ts';
import { taskListQuerySchema } from '../../../features/staff/tasks/table/contracts/taskTable.schemas.ts';
import { sessionCalendarQuerySchema, sessionTableQuerySchema } from '../../../features/programming/sessions/contracts/session.schemas.ts';
import { calendarDateSchema, hasOrderedCalendarBounds, hasPairedCalendarBounds } from './dateRange.ts';

const rangeSchema = z.object({
  start: calendarDateSchema().optional(),
  end: calendarDateSchema().optional(),
}).refine(hasPairedCalendarBounds).refine(hasOrderedCalendarBounds);

describe('Calendar date ranges', () => {
  it.each([
    [{}, true],
    [{ start: '2026-01-01' }, false],
    [{ end: '2026-01-01' }, false],
    [{ start: '2026-01-01', end: '2026-01-01' }, true],
    [{ start: '2025-01-01', end: '2027-01-01' }, true],
    [{ start: '2026-01-02', end: '2026-01-01' }, false],
    [{ start: '2026-02-30', end: '2026-03-01' }, false],
    [{ start: '0000-01-01', end: '0000-01-02' }, false],
  ])('validates %o', (range, expected) => {
    expect(rangeSchema.safeParse(range).success).toBe(expected);
  });
});

describe('Calendar query range contracts', () => {
  it.each([hoursCalendarQuerySchema, hoursTableQuerySchema, taskListQuerySchema, sessionTableQuerySchema])(
    'accepts omitted and multi-year bounds and rejects incomplete or reversed bounds',
    schema => {
      expect(schema.querystring.safeParse({}).success).toBe(true);
      expect(schema.querystring.safeParse({ start: '2025-01-01', end: '2027-01-01' }).success).toBe(true);
      expect(schema.querystring.safeParse({ start: '2026-01-01' }).success).toBe(false);
      expect(schema.querystring.safeParse({ start: '2026-02-01', end: '2026-01-01' }).success).toBe(false);
    },
  );

  it.each([taskCalendarQuerySchema, sessionCalendarQuerySchema])('requires both bounds for the task and session calendars', schema => {
    expect(schema.querystring.safeParse({}).success).toBe(false);
    expect(schema.querystring.safeParse({ start: '2025-01-01', end: '2027-01-01' }).success).toBe(true);
  });
});
