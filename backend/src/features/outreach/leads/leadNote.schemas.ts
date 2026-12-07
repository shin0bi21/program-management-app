import { z } from 'zod';

const leadParams = z.object({ id: z.string().uuid('Invalid lead ID') });
const noteBody = z.object({
  details: z.string().trim().min(1, 'Note is required').max(500, 'Note must be 500 characters or fewer'),
}).strict();

export const leadNotesSchema = { params: leadParams };
export const createLeadNoteSchema = { params: leadParams, body: noteBody };
export const updateLeadNoteSchema = {
  params: leadParams.extend({ noteId: z.string().uuid('Invalid note ID') }),
  body: noteBody,
};
export const deleteLeadNoteSchema = {
  params: leadParams.extend({ noteId: z.string().uuid('Invalid note ID') }),
};
export type SetLeadNoteInput = z.infer<typeof noteBody>;
export type UpdateLeadNoteInput = z.infer<typeof updateLeadNoteSchema.body>;
