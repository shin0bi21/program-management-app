import { z } from 'zod';

/** An active staff member; `writable` says whether the user may change their records in the requested feature, and is false without one. */
export const staffReferenceSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  role: z.string(),
  writable: z.boolean(),
});

export const staffReferenceDataSchema = {
  querystring: z.strictObject({ feature: z.enum(['tasks', 'hours']).optional() }),
  response: { 200: z.array(staffReferenceSchema) },
};

export type StaffReference = z.infer<typeof staffReferenceSchema>;
export type StaffReferenceFeature = z.infer<typeof staffReferenceDataSchema.querystring>['feature'];
