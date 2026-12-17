import { z } from 'zod';

const params = z.object({ id: z.string().uuid('Invalid youth ID') });

export const youthProfileNotesSchema = { params };
export const youthProfileNoteParamsSchema = {
  params: params.extend({ noteId: z.string().uuid('Invalid note ID') }),
};
export const youthProfileNoteCategorySchema = z.enum(['general', 'health', 'preference'], { error: 'Choose a category' });

export const setYouthProfileNoteSchema = {
  body: z.object({
    category: youthProfileNoteCategorySchema,
    details: z.string().trim().min(1, 'Note is required').max(5000),
  }),
};
export type YouthProfileNoteCategory = z.infer<typeof youthProfileNoteCategorySchema>;
export type SetYouthProfileNoteInput = z.infer<typeof setYouthProfileNoteSchema.body>;
