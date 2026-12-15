import { z } from 'zod';

const params = z.object({ id: z.string().uuid('Invalid youth ID') });

export const youthProfileNotesSchema = { params };
export const youthProfileNoteParamsSchema = {
  params: params.extend({ noteId: z.string().uuid('Invalid note ID') }),
};
export const setYouthProfileNoteSchema = {
  body: z.object({
    category: z.enum(['general', 'health', 'preference']),
    details: z.string().trim().min(1, 'Note is required').max(5000),
  }),
};
export type SetYouthProfileNoteInput = z.infer<typeof setYouthProfileNoteSchema.body>;
