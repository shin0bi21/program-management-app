import { z } from 'zod';
import { cursorListFields } from '../../common/validation/queryParams.ts';
import { calendarDateSchema, hasOrderedCalendarBounds, hasPairedCalendarBounds } from '../../common/validation/dateRange.ts';

export const hoursCategorySchema = z.enum([
  'session',
  'planning_prep',
  'meeting',
  'accounting',
  'marketing',
  'outreach',
  'maintenance',
  'other',
], { error: 'Select a category' });

export const hoursTypeSchema = z.enum(['session', 'regular']);
const dateSchema = calendarDateSchema();

const hoursId = z.string().uuid('Invalid time entry ID');
export const hoursParamsSchema = {
  params: z.object({ id: hoursId }),
};

/**
 * Parses a comma-separated query value as validated selections; omission selects nothing.
 * @param schema - Validation applied to each supplied selection.
 * @example commaSeparated(z.string().uuid()) // accepts a comma-separated list of UUIDs
 */
const commaSeparated = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(value => (
  typeof value === 'string' && value ? value.split(',') : []
), z.array(schema));

const hoursFilterFields = {
  staffIds: commaSeparated(z.string().uuid('Invalid staff ID')),
  categories: commaSeparated(hoursCategorySchema),
  programIds: commaSeparated(z.string().uuid('Invalid program ID')),
  types: commaSeparated(hoursTypeSchema),
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  search: z.string().trim().max(120).optional().default(''),
};

export const hoursCalendarQuerySchema = {
  querystring: z.object({
    ...hoursFilterFields,
    start: dateSchema.optional(),
    end: dateSchema.optional(),
  }).refine(hasPairedCalendarBounds, {
    message: 'Start and end dates must be provided together',
    path: ['end'],
  }).refine(hasOrderedCalendarBounds, {
    message: 'Start date must be on or before end date',
    path: ['end'],
  }),
};

export const hoursTableQuerySchema = {
  querystring: z.object({
    ...hoursFilterFields,
    start: dateSchema.optional(),
    end: dateSchema.optional(),
    ...cursorListFields(['firstName', 'lastName', 'date', 'program', 'cycle', 'category', 'hours', 'note', 'type'], 'date', 'desc'),
  }).refine(hasPairedCalendarBounds, {
    message: 'Start and end dates must be provided together',
    path: ['end'],
  }).refine(hasOrderedCalendarBounds, {
    message: 'Start date must be on or before end date',
    path: ['end'],
  }),
};

export const hoursSessionQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID'),
    date: dateSchema,
  }),
};

export const hoursCycleSummaryQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID'),
    cycleId: z.string().uuid('Invalid cycle ID'),
  }),
};

export const hoursPayPeriodQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID'),
    date: dateSchema.optional(),
  }),
};

const hoursFields = z.strictObject({
  staffId: z.string().min(1, 'Select a staff member').uuid('Invalid staff ID'),
  hours: z.number().positive('Hours must be greater than zero').max(24, 'Hours cannot exceed 24'),
  note: z.string(),
  type: hoursTypeSchema,
  date: dateSchema,
  programId: z.string().min(1, 'Select a program').uuid('Invalid program ID'),
  category: hoursCategorySchema,
  sessionId: z.string().min(1, 'Select a session').uuid('Invalid session ID'),
});

const submittedHoursNote = z.string().trim().min(1, 'Note is required').max(2000, 'Note cannot exceed 2000 characters');
const sharedHoursFields = hoursFields.pick({ staffId: true, hours: true, note: true });

const regularHours = sharedHoursFields.extend({
  type: z.literal('regular'),
  date: hoursFields.shape.date,
  programId: hoursFields.shape.programId,
  category: hoursFields.shape.category,
});
const sessionHours = sharedHoursFields.extend({
  type: z.literal('session'),
  sessionId: hoursFields.shape.sessionId,
});

export const hoursRecordSchema = z.discriminatedUnion('type', [regularHours, sessionHours]);

const hoursEditFields = hoursFields.extend({ note: submittedHoursNote }).partial();

const hoursEditBody = hoursEditFields.refine(
  input => Object.keys(input).length > 0,
  { message: 'At least one hours field is required' },
);

const hoursWriteBody = z.discriminatedUnion('type', [
  regularHours.extend({ note: submittedHoursNote }),
  sessionHours.extend({ note: submittedHoursNote }),
]);

export const createHoursSchema = { body: hoursWriteBody };
export const editHoursSchema = { ...hoursParamsSchema, body: hoursEditBody };

// The session picker's date is a lookup value. The saved session supplies the work date.
export const hoursFormSchema = z.preprocess((draft: z.input<typeof hoursEditFields>) => {
  const { type, date, sessionId, programId, category, ...fields } = draft;
  return type === 'session'
    ? { ...fields, type, sessionId }
    : { ...fields, type, date, programId, category };
}, hoursWriteBody);

export type HoursCalendarQuery = z.infer<typeof hoursCalendarQuerySchema.querystring>;
export type HoursTableQuery = z.infer<typeof hoursTableQuerySchema.querystring>;
export type HoursCycleSummaryQuery = z.infer<typeof hoursCycleSummaryQuerySchema.querystring>;
export type HoursPayPeriodQuery = z.infer<typeof hoursPayPeriodQuerySchema.querystring>;
export type HoursSessionQuery = z.infer<typeof hoursSessionQuerySchema.querystring>;
export type HoursCategory = z.infer<typeof hoursCategorySchema>;
export type HoursType = z.infer<typeof hoursTypeSchema>;
export type SetHoursInput = z.infer<typeof createHoursSchema.body> | z.infer<typeof editHoursSchema.body>;
