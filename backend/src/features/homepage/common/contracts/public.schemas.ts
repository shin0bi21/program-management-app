import { z } from 'zod';
import { messageSchema } from '../../../auth/common/contracts/auth.schemas.ts';
import { externalLeadSubmitterRoleSchema, leadDataSchema } from '../../../outreach/leads/common/contracts/lead.schemas.ts';
import { programSchema } from '../../../programming/programs/common/contracts/program.schemas.ts';
import { sessionSchema } from '../../../programming/sessions/common/contracts/session.schemas.ts';

/** A public youth program with its next noncancelled sessions. */
const homepageProgramSchema = programSchema.pick({
  id: true, title: true, description: true, enrollmentRequired: true, minAge: true, maxAge: true,
}).extend({
  sessions: z.array(sessionSchema.pick({ id: true, title: true, date: true })),
});

export const homepageProgramsSchema = {
  response: { 200: z.object({ programs: z.array(homepageProgramSchema) }) },
};

export const publicLeadSchema = {
  body: leadDataSchema.extend({
    submittedByRole: externalLeadSubmitterRoleSchema,
    website: z.literal('').optional(),
  }),
  response: { 201: messageSchema },
};

export type HomepageProgram = z.infer<typeof homepageProgramSchema>;
export type PublicLeadInput = z.infer<typeof publicLeadSchema.body>;
export type PublicLeadResult = z.infer<typeof publicLeadSchema.response[201]>;
