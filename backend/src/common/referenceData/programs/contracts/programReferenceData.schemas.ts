import { z } from 'zod';
import { programScopeSchema } from '../../../contracts/programScope.schemas.ts';

export const programReferenceSchema = z.object({
  id: z.string(),
  title: z.string(),
});

export const programReferenceDataSchema = {
  querystring: z.strictObject({
    scope: programScopeSchema.optional(),
    includeInternal: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  }),
  response: { 200: z.array(programReferenceSchema) },
};

export type ProgramReference = z.infer<typeof programReferenceSchema>;
export type ProgramReferenceQuery = z.infer<typeof programReferenceDataSchema.querystring>;
