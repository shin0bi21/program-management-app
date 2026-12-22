import { z } from 'zod';

const params = z.object({ id: z.string().uuid('Invalid lead ID') });

/** A lead's follow-up note with its author's display name. */
const leadNoteSchema = z.object({
  id: z.string(),
  leadId: z.string(),
  category: z.literal('follow_up'),
  details: z.string(),
  createdAt: z.string(),
  createdBy: z.string(),
});

export const leadNotesSchema = {
  params,
  response: { 200: z.array(leadNoteSchema) },
};
export const leadNoteParamsSchema = {
  params: params.extend({ noteId: z.string().uuid('Invalid note ID') }),
};
export const setLeadNoteSchema = {
  body: z.object({
    details: z.string().trim().min(1, 'Note is required').max(500, 'Note must be 500 characters or fewer'),
  }).strict(),
  response: { 200: leadNoteSchema, 201: leadNoteSchema },
};
export type LeadNote = z.infer<typeof leadNoteSchema>;
export type SetLeadNoteInput = z.infer<typeof setLeadNoteSchema.body>;
