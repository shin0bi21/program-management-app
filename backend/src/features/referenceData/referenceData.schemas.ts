import { z } from 'zod';

export const programReferenceDataSchema = {
  querystring: z.object({
    assignedOnly: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
    includeInternal: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  }),
};

export const staffReferenceDataSchema = {
  querystring: z.object({ feature: z.enum(['tasks', 'hours']) }),
};

export type StaffReferenceFeature = z.infer<typeof staffReferenceDataSchema.querystring>['feature'];
export type ProgramReferenceDataQuery = z.infer<typeof programReferenceDataSchema.querystring>;
