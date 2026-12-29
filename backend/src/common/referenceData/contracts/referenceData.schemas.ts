import { z } from 'zod';
import { programScopeSchema } from '../../contracts/programScope.schemas.ts';

/**
 * Describes one selectable reference option: its stored ID and display name.
 * @param idSchema - Schema of the option's ID, such as a domain enum.
 * @example optionSchema(taskStatusSchema) // { id: 'open', name: 'Open' }
 */
export function optionSchema<T extends z.ZodType>(idSchema: T) {
  return z.object({ id: idSchema, name: z.string() });
}

export const programCategorySchema = z.enum([
  'session',
  'planning_prep',
  'meeting',
  'accounting',
  'marketing',
  'outreach',
  'maintenance',
  'purchasing',
  'other',
], { error: 'Select a category' });

export const cycleStatusSchema = z.enum(['upcoming', 'active', 'completed']);

/** A cycle with its inclusive date bounds and where today falls in them. */
export const cycleReferenceSchema = z.object({
  id: z.string(),
  title: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  status: cycleStatusSchema,
});

export const programReferenceSchema = z.object({
  id: z.string(),
  title: z.string(),
});

/** An active staff member; `writable` says whether the user may change their records in the requested feature, and is false without one. */
export const staffReferenceSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  role: z.string(),
  writable: z.boolean(),
});

export const schoolReferenceSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export const youthReferenceSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
});

export const cycleReferenceDataSchema = {
  response: { 200: z.array(cycleReferenceSchema) },
};

export const programCategoryReferenceDataSchema = {
  querystring: z.strictObject({
    programId: z.string().uuid('Invalid program ID').optional(),
  }),
  response: { 200: z.array(optionSchema(programCategorySchema)) },
};

export const programReferenceDataSchema = {
  querystring: z.strictObject({
    scope: programScopeSchema.optional(),
    includeInternal: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  }),
  response: { 200: z.array(programReferenceSchema) },
};

export const staffReferenceDataSchema = {
  querystring: z.strictObject({ feature: z.enum(['tasks', 'hours']).optional() }),
  response: { 200: z.array(staffReferenceSchema) },
};

export const schoolReferenceDataSchema = {
  response: { 200: z.array(schoolReferenceSchema) },
};

export const youthReferenceDataSchema = {
  response: { 200: z.array(youthReferenceSchema) },
};

export type ProgramCategory = z.infer<typeof programCategorySchema>;
export type ProgramCategoryReference = z.infer<typeof programCategoryReferenceDataSchema.response[200]>[number];
export type CycleReference = z.infer<typeof cycleReferenceSchema>;
export type ProgramReference = z.infer<typeof programReferenceSchema>;
export type ProgramReferenceQuery = z.infer<typeof programReferenceDataSchema.querystring>;
export type StaffReference = z.infer<typeof staffReferenceSchema>;
export type StaffReferenceFeature = z.infer<typeof staffReferenceDataSchema.querystring>['feature'];
export type SchoolReference = z.infer<typeof schoolReferenceSchema>;
export type YouthReference = z.infer<typeof youthReferenceSchema>;
