import { z } from 'zod';
import { calendarDateSchema } from '../../../../../common/contracts/validation/dateRange.ts';
import { optionSchema } from '../../../../referenceData/contracts/referenceData.schemas.ts';

export const HOURS_CATEGORY_OPTIONS = [
  { id: 'session', name: 'Session' },
  { id: 'planning_prep', name: 'Planning / Prep' },
  { id: 'meeting', name: 'Meeting' },
  { id: 'accounting', name: 'Accounting' },
  { id: 'marketing', name: 'Marketing' },
  { id: 'outreach', name: 'Outreach' },
  { id: 'maintenance', name: 'Maintenance' },
  { id: 'other', name: 'Other' },
] as const;

export const hoursCategorySchema = z.enum(Array.from(HOURS_CATEGORY_OPTIONS, ({ id }) => id), { error: 'Select a category' });

export const hoursReferenceDataSchema = {
  response: { 200: z.object({ categories: z.array(optionSchema(hoursCategorySchema)) }) },
};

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
  firstName: z.string(),
  lastName: z.string(),
  program: z.string(),
  cycle: z.string().nullable(),
  categoryLabel: z.string(),
});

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
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  search: z.string().trim().max(120).optional().default(''),
});

export const hoursDateFiltersSchema = hoursFiltersSchema.extend({
  start: dateSchema.optional(),
  end: dateSchema.optional(),
});

const hoursFields = z.strictObject({
  staffId: z.string().min(1, 'Select a staff member').uuid('Invalid staff ID'),
  hours: z.number().positive('Hours must be greater than zero').max(24, 'Hours cannot exceed 24'),
  note: z.string().trim().min(1, 'Note is required').max(2000, 'Note cannot exceed 2000 characters'),
  date: dateSchema,
  programId: z.string().min(1, 'Select a program').uuid('Invalid program ID'),
  category: hoursCategorySchema,
});

const hoursEditBody = hoursFields.partial().refine(
  input => Object.keys(input).length > 0,
  { message: 'Include at least one change in the edit request.' },
);

export const createHoursSchema = { body: hoursFields, response: { 201: hoursSchema } };
export const editHoursSchema = { ...hoursParamsSchema, body: hoursEditBody, response: { 200: hoursSchema } };

export type Hours = z.infer<typeof hoursSchema>;
export type HoursFilters = z.infer<typeof hoursFiltersSchema>;
export type HoursReferenceData = z.infer<typeof hoursReferenceDataSchema.response[200]>;
export type CreateHoursInput = z.infer<typeof createHoursSchema.body>;
export type EditHoursInput = z.infer<typeof editHoursSchema.body>;
