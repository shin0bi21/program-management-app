import { z } from 'zod';
import { optionSchema } from '../../../../../common/referenceData/contracts/referenceData.schemas.ts';
import { sessionLinkedYouthSchema } from '../../common/contracts/session.schemas.ts';

export const sessionNoteCategorySchema = z.enum(['general', 'attendance', 'behaviour', 'achievement'], { error: 'Choose a category' });

/** A session note with its author's display name and linked youth. */
export const sessionNoteSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  category: sessionNoteCategorySchema,
  categoryLabel: z.string(),
  details: z.string(),
  createdAt: z.string(),
  createdBy: z.string(),
  youth: z.array(sessionLinkedYouthSchema),
});

export const sessionNotesSchema = {
  params: z.object({ sessionId: z.string().uuid('Invalid session ID') }),
  response: { 200: z.array(sessionNoteSchema) },
};

export const sessionNoteParamsSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    noteId: z.string().uuid('Invalid note ID'),
  }),
};

export const setSessionNoteSchema = {
  body: z.object({
    category: sessionNoteCategorySchema,
    details: z.string().trim().min(1, 'Note is required').max(5000),
    youthIds: z.array(z.string().uuid('Invalid youth ID')).max(50).default([]),
  }).refine(
    data => new Set(data.youthIds).size === data.youthIds.length,
    { message: 'Youth attachments must be unique', path: ['youthIds'] },
  ),
  response: { 200: sessionNoteSchema, 201: sessionNoteSchema },
};

export const unlinkSessionNoteYouthSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    noteId: z.string().uuid('Invalid note ID'),
    youthId: z.string().uuid('Invalid youth ID'),
  }),
};

export const sessionNoteReferenceDataSchema = {
  response: {
    200: z.object({
      categories: z.array(optionSchema(sessionNoteCategorySchema)),
    }),
  },
};

export type SessionNote = z.infer<typeof sessionNoteSchema>;
export type SessionNoteCategory = z.infer<typeof sessionNoteCategorySchema>;
export type SetSessionNoteInput = z.infer<typeof setSessionNoteSchema.body>;
export type SessionNoteReferenceData = z.infer<typeof sessionNoteReferenceDataSchema.response[200]>;

export const SESSION_NOTE_CATEGORY_OPTIONS = [
  { id: 'general', name: 'General' },
  { id: 'attendance', name: 'Attendance' },
  { id: 'behaviour', name: 'Behaviour' },
  { id: 'achievement', name: 'Achievement' },
] satisfies SessionNoteReferenceData['categories'];
