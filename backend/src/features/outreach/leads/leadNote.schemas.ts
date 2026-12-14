import { z } from 'zod';

const params = z.object({ id: z.string().uuid('Invalid lead ID') });
const noteParams = params.extend({ noteId: z.string().uuid('Invalid note ID') });
const body = z.object({
  details: z.string().trim().min(1, 'Note is required').max(500, 'Note must be 500 characters or fewer'),
}).strict();

export const leadNotesSchema = { params };
export const createLeadNoteSchema = { params, body };
export const updateLeadNoteSchema = { params: noteParams, body };
export const deleteLeadNoteSchema = { params: noteParams };
export type SetLeadNoteInput = z.infer<typeof body>;
