import { z } from 'zod';
import { optionSchema } from '../../contracts/option.schemas.ts';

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

export const programCategoryReferenceDataSchema = {
  querystring: z.strictObject({
    programId: z.string().uuid('Invalid program ID').optional(),
  }),
  response: { 200: z.array(optionSchema(programCategorySchema)) },
};

export type ProgramCategory = z.infer<typeof programCategorySchema>;
export type ProgramCategoryReference = z.infer<typeof programCategoryReferenceDataSchema.response[200]>[number];
