import { z } from 'zod';

const params = z.object({ id: z.string().uuid('Invalid lead ID') });

export const leadNotesSchema = { params };
export const leadNoteParamsSchema = {
  params: params.extend({ noteId: z.string().uuid('Invalid note ID') }),
};
export const setLeadNoteSchema = {
  body: z.object({
    details: z.string().trim().min(1, 'Note is required').max(500, 'Note must be 500 characters or fewer'),
  }).strict(),
};
export type SetLeadNoteInput = z.infer<typeof setLeadNoteSchema.body>;
