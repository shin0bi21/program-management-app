import { z } from 'zod';
import { calendarDateSchema } from '../../../../../common/contracts/validation/dateRange.ts';
import { commaSeparated } from '../../../../../common/contracts/validation/queryParams.ts';
import { optionSchema } from '../../../../../common/referenceData/contracts/referenceData.schemas.ts';

import { programCategorySchema } from '../../../../../common/referenceData/contracts/referenceData.schemas.ts';

export const hoursReferenceDataSchema = {
  response: { 200: z.object({ categories: z.array(optionSchema(programCategorySchema)) }) },
};

const dateSchema = calendarDateSchema();

/** A complete hours entry as every hours read and save returns it. */
export const hoursSchema = z.object({
  id: z.string(),
  staffId: z.string(),
  date: z.string(),
  programId: z.string(),
  category: programCategorySchema,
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

export const hoursFiltersSchema = z.object({
  staffIds: commaSeparated(z.string().uuid('Invalid staff ID')),
  categories: commaSeparated(programCategorySchema),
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
  category: programCategorySchema,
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
