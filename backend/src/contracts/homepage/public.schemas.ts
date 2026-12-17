import { z } from 'zod';
import { externalLeadSubmitterRoleSchema, leadDataSchema } from '../outreach/leads/lead.schemas.ts';

export const publicLeadSchema = {
  body: leadDataSchema.extend({
    submittedByRole: externalLeadSubmitterRoleSchema,
    website: z.literal('').optional(),
  }),
};

export type PublicLeadInput = z.infer<typeof publicLeadSchema.body>;
