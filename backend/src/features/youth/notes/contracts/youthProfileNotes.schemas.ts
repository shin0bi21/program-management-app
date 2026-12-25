import { z } from 'zod';
import { optionSchema } from '../../../../common/referenceData/contracts/referenceData.schemas.ts';

const params = z.object({ id: z.string().uuid('Invalid youth ID') });

export const youthProfileNoteCategorySchema = z.enum(['general', 'health', 'preference'], { error: 'Choose a category' });

/** A youth's profile note with its author's display name. */
const youthProfileNoteSchema = z.object({
  id: z.string(),
  youthId: z.string(),
  category: youthProfileNoteCategorySchema,
  categoryLabel: z.string(),
  details: z.string(),
  createdAt: z.string(),
  createdBy: z.string(),
});

export const youthProfileNotesSchema = {
  params,
  response: { 200: z.array(youthProfileNoteSchema) },
};
export const youthProfileNoteParamsSchema = {
  params: params.extend({ noteId: z.string().uuid('Invalid note ID') }),
};

export const setYouthProfileNoteSchema = {
  body: z.object({
    category: youthProfileNoteCategorySchema,
    details: z.string().trim().min(1, 'Note is required').max(5000),
  }),
  response: { 200: youthProfileNoteSchema, 201: youthProfileNoteSchema },
};
export const youthProfileNoteReferenceDataSchema = {
  response: {
    200: z.object({
      categories: z.array(optionSchema(youthProfileNoteCategorySchema)),
    }),
  },
};

export type YouthProfileNote = z.infer<typeof youthProfileNoteSchema>;
export type YouthProfileNoteCategory = z.infer<typeof youthProfileNoteCategorySchema>;
export type SetYouthProfileNoteInput = z.infer<typeof setYouthProfileNoteSchema.body>;
export type YouthProfileNoteReferenceData = z.infer<typeof youthProfileNoteReferenceDataSchema.response[200]>;

export const YOUTH_PROFILE_NOTE_CATEGORY_OPTIONS = [
  { id: 'general', name: 'General' },
  { id: 'health', name: 'Health' },
  { id: 'preference', name: 'Preference' },
] satisfies YouthProfileNoteReferenceData['categories'];
