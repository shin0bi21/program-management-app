import { z } from 'zod';
import { optionSchema } from '../../../referenceData/contracts/referenceData.schemas.ts';
import { sessionSchema } from '../../../programming/sessions/contracts/session.schemas.ts';
import { cursorListFields, cursorPageSchema } from '../../../../common/contracts/validation/queryParams.ts';
import { calendarDateSchema, hasOrderedCalendarBounds, hasPairedCalendarBounds } from '../../../../common/contracts/validation/dateRange.ts';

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
export const hoursSortKeySchema = z.enum(['firstName', 'lastName', 'date', 'program', 'cycle', 'category', 'hours', 'note']);
const dateSchema = calendarDateSchema();

/** A complete hours entry as every hours read and save returns it. */
export const hoursSchema = z.object({
  id: z.string(),
  staffId: z.string(),
  date: z.string(),
  programId: z.string(),
  category: hoursCategorySchema,
  hours: z.number(),
  note: z.string(),
  sessionId: z.string().nullable(),
  firstName: z.string(),
  lastName: z.string(),
  program: z.string(),
  cycleId: z.string(),
  cycle: z.string(),
  cycleStartsOn: z.string(),
  cycleEndsOn: z.string(),
  sessionTitle: z.string().nullable(),
  categoryLabel: z.string(),
  type: hoursTypeSchema,
});

/** Category totals, largest first. */
const hoursBreakdownSchema = z.array(z.object({ category: hoursCategorySchema, categoryLabel: z.string(), hours: z.number() }));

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

const hoursFiltersSchema = z.object({
  staffIds: commaSeparated(z.string().uuid('Invalid staff ID')),
  categories: commaSeparated(hoursCategorySchema),
  programIds: commaSeparated(z.string().uuid('Invalid program ID')),
  types: commaSeparated(hoursTypeSchema),
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  search: z.string().trim().max(120).optional().default(''),
});

export const hoursReferenceDataSchema = {
  response: {
    200: z.object({
      categories: z.array(optionSchema(hoursCategorySchema)),
      types: z.array(optionSchema(hoursTypeSchema)),
    }),
  },
};

export const hoursCalendarQuerySchema = {
  querystring: hoursFiltersSchema.extend({
    start: dateSchema.optional(),
    end: dateSchema.optional(),
  }).refine(hasPairedCalendarBounds, {
    message: 'Start and end dates must be provided together',
    path: ['end'],
  }).refine(hasOrderedCalendarBounds, {
    message: 'Start date must be on or before end date',
    path: ['end'],
  }),
  response: { 200: z.array(hoursSchema) },
};

export const hoursTableQuerySchema = {
  querystring: hoursFiltersSchema.extend({
    start: dateSchema.optional(),
    end: dateSchema.optional(),
    ...cursorListFields(hoursSortKeySchema.options, 'date', 'desc'),
  }).refine(hasPairedCalendarBounds, {
    message: 'Start and end dates must be provided together',
    path: ['end'],
  }).refine(hasOrderedCalendarBounds, {
    message: 'Start date must be on or before end date',
    path: ['end'],
  }),
  response: { 200: cursorPageSchema(hoursSchema) },
};

export const hoursSessionQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID'),
    date: dateSchema,
  }),
  response: { 200: z.array(sessionSchema.pick({ id: true, title: true, date: true })) },
};

export const hoursCycleSummaryQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID'),
    cycleId: z.string().uuid('Invalid cycle ID'),
  }),
  response: {
    200: z.object({ periodCount: z.number(), averageHours: z.number(), breakdown: hoursBreakdownSchema }),
  },
};

export const hoursPayPeriodQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID'),
    date: dateSchema.optional(),
  }),
  response: {
    200: z.object({ periodStart: z.string(), periodEnd: z.string(), totalHours: z.number(), breakdown: hoursBreakdownSchema }),
  },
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

export const createHoursSchema = { body: hoursWriteBody, response: { 201: hoursSchema } };
export const editHoursSchema = { ...hoursParamsSchema, body: hoursEditBody, response: { 200: hoursSchema } };

// The session picker's date is a lookup value. The saved session supplies the work date.
export const hoursFormSchema = z.preprocess((draft: z.input<typeof hoursEditFields>) => {
  const { type, date, sessionId, programId, category, ...fields } = draft;
  return type === 'session'
    ? { ...fields, type, sessionId }
    : { ...fields, type, date, programId, category };
}, hoursWriteBody);

export type Hours = z.infer<typeof hoursSchema>;
export type HoursFilters = z.infer<typeof hoursFiltersSchema>;
export type HoursSortKey = z.infer<typeof hoursSortKeySchema>;
export type HoursReferenceData = z.infer<typeof hoursReferenceDataSchema.response[200]>;
export type HoursSessionOption = z.infer<typeof hoursSessionQuerySchema.response[200]>[number];
export type HoursCycleSummary = z.infer<typeof hoursCycleSummaryQuerySchema.response[200]>;
export type HoursPayPeriod = z.infer<typeof hoursPayPeriodQuerySchema.response[200]>;
export type HoursCalendarQuery = z.infer<typeof hoursCalendarQuerySchema.querystring>;
export type HoursTableQuery = z.infer<typeof hoursTableQuerySchema.querystring>;
export type HoursCycleSummaryQuery = z.infer<typeof hoursCycleSummaryQuerySchema.querystring>;
export type HoursPayPeriodQuery = z.infer<typeof hoursPayPeriodQuerySchema.querystring>;
export type HoursSessionQuery = z.infer<typeof hoursSessionQuerySchema.querystring>;
export type HoursCategory = z.infer<typeof hoursCategorySchema>;
export type HoursType = z.infer<typeof hoursTypeSchema>;
export type SetHoursInput = z.infer<typeof createHoursSchema.body> | z.infer<typeof editHoursSchema.body>;
