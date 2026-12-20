import { z } from 'zod';
import { sessionLinkedYouthSchema } from '../../common/contracts/session.schemas.ts';

/** Attachment metadata with its uploader's display name and linked youth; file sizes are bytes. */
const sessionAttachmentSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  originalFilename: z.string(),
  mimeType: z.string(),
  fileSize: z.number(),
  createdAt: z.string(),
  createdBy: z.string(),
  youth: z.array(sessionLinkedYouthSchema),
});

const multipartYouthIds = z.preprocess(value => {
  if (value === undefined || value === '') return [];
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}, z.array(z.string().uuid('Invalid youth ID')).max(50));

// Serves the attachment list (200) and the multipart upload (201), whose fields are read with createSessionAttachmentSchema.
export const sessionAttachmentsSchema = {
  params: z.object({ sessionId: z.string().uuid('Invalid session ID') }),
  response: { 200: z.array(sessionAttachmentSchema), 201: sessionAttachmentSchema },
};

export const createSessionAttachmentSchema = {
  body: z.object({
    title: z.string().trim().min(1, 'Title is required').max(160),
    description: z.string().trim().max(5000).optional().transform(value => value || null),
    youthIds: multipartYouthIds,
  }).refine(data => new Set(data.youthIds).size === data.youthIds.length, {
    message: 'Youth attachments must be unique',
    path: ['youthIds'],
  }),
};

export const setSessionAttachmentSchema = {
  body: z.object({
    title: z.string().trim().min(1, 'Title is required').max(160),
    description: z.string().trim().max(5000).nullable().transform(value => value || null),
    youthIds: z.array(z.string().uuid('Invalid youth ID')).max(50),
  }).refine(data => new Set(data.youthIds).size === data.youthIds.length, {
    message: 'Youth attachments must be unique',
    path: ['youthIds'],
  }),
  response: { 200: sessionAttachmentSchema },
};

export const sessionAttachmentParamsSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    attachmentId: z.string().uuid('Invalid attachment ID'),
  }),
};

export type SessionAttachment = z.infer<typeof sessionAttachmentSchema>;
export type CreateSessionAttachmentInput = z.infer<typeof createSessionAttachmentSchema.body>;
export type SetSessionAttachmentInput = z.infer<typeof setSessionAttachmentSchema.body>;
