import { SESSION_TYPES } from '../../../common/types/programming.ts';
import { z } from 'zod';
import { cursorListFields } from '../../../common/validation/queryParams.ts';
import { calendarDateSchema, hasOrderedCalendarBounds, hasPairedCalendarBounds } from '../../../common/validation/dateRange.ts';

const dateSchema = calendarDateSchema();
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must use HH:mm');

/**
 * Parses at most 20 filter values from comma-separated strings or repeated query parameters.
 * @param schema - Validation applied to each supplied filter value.
 * @example commaSeparated(z.string()).parse('a,b') // ['a', 'b']
 */
const commaSeparated = <T extends z.ZodType>(schema: T) => z.preprocess(value => {
  if (value === undefined) return [];
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap(item => typeof item === 'string' ? item.split(',') : item);
}, z.array(schema).max(20));

const sessionFields = z.strictObject({
  sessionType: z.enum(SESSION_TYPES),
  title: z.string().trim().min(1, 'Title is required').max(160),
  date: dateSchema,
  startTime: timeSchema,
  endTime: timeSchema,
  description: z.string().trim().max(5000).nullable().optional(),
});

const sessionId = z.string().uuid('Invalid session ID');

const sessionTimeOrder = {
  check: (data: { startTime?: string; endTime?: string }) => !data.startTime || !data.endTime || data.endTime > data.startTime,
  issue: { message: 'End time must be after start time', path: ['endTime'] },
};

const createSessionBody = sessionFields.partial({ date: true, startTime: true, endTime: true })
  .extend({ programId: z.string().uuid('Invalid program ID') })
  .refine(sessionTimeOrder.check, sessionTimeOrder.issue);

const editSessionBody = sessionFields.partial()
  .refine(data => Object.keys(data).length > 0, { message: 'At least one session field is required' })
  .refine(sessionTimeOrder.check, sessionTimeOrder.issue);

export const createSessionSchema = { body: createSessionBody };
export const editSessionSchema = { params: z.object({ sessionId }), body: editSessionBody };

const sessionFilterFields = {
  programIds: commaSeparated(z.string().uuid('Invalid program ID')),
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  sessionTypes: commaSeparated(z.enum(SESSION_TYPES)),
  statuses: commaSeparated(z.enum(['upcoming', 'completed'])),
  search: z.string().trim().max(120).optional().default(''),
};

export const sessionTableQuerySchema = {
  querystring: z.object({
    ...sessionFilterFields,
    start: dateSchema.optional(),
    end: dateSchema.optional(),
    ...cursorListFields(['program', 'cycle', 'title', 'date', 'time', 'type', 'status'], 'date', 'desc'),
  }).refine(hasPairedCalendarBounds, {
    message: 'Session range requires both start and end',
    path: ['end'],
  }).refine(hasOrderedCalendarBounds, {
    message: 'Session range end must be on or after start',
    path: ['end'],
  }),
};

export const sessionCalendarQuerySchema = {
  querystring: z.object({
    ...sessionFilterFields,
    start: calendarDateSchema('Start date'),
    end: calendarDateSchema('End date'),
  }).refine(hasOrderedCalendarBounds, {
    message: 'Session range end must be on or after start',
    path: ['end'],
  }),
};

export const sessionRosterSchema = {
  params: z.object({ sessionId: z.string() }),
};

export const saveAttendanceSchema = {
  params: z.object({ sessionId: z.string().uuid('Invalid session ID') }),
  body: z.object({
    records: z.array(z.object({
      youthId: z.string().uuid('Invalid youth ID'),
      status: z.enum(['present', 'absent', 'late', 'excused']),
      notes: z.string().trim().max(5000).nullable().optional(),
    })).max(200).refine(
      records => new Set(records.map(record => record.youthId)).size === records.length,
      { message: 'Attendance records must contain unique youth' },
    ),
  }),
};

export const deleteSessionSchema = {
  params: z.object({ sessionId: z.string().uuid() }),
};
export const sessionNotesSchema = {
  params: z.object({ sessionId: z.string().uuid('Invalid session ID') }),
};
export const createSessionNoteSchema = {
  params: z.object({ sessionId: z.string().uuid('Invalid session ID') }),
  body: z.object({
    category: z.enum(['general', 'attendance', 'behaviour', 'achievement']),
    details: z.string().trim().min(1, 'Note is required').max(5000),
    youthIds: z.array(z.string().uuid('Invalid youth ID')).max(50).default([]),
  }).refine(
    data => new Set(data.youthIds).size === data.youthIds.length,
    { message: 'Youth attachments must be unique', path: ['youthIds'] },
  ),
};
export const updateSessionNoteSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    noteId: z.string().uuid('Invalid note ID'),
  }),
  body: createSessionNoteSchema.body,
};
export const deleteSessionNoteSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    noteId: z.string().uuid('Invalid note ID'),
  }),
};
export const unlinkSessionNoteYouthSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    noteId: z.string().uuid('Invalid note ID'),
    youthId: z.string().uuid('Invalid youth ID'),
  }),
};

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

export const sessionAttachmentsSchema = {
  params: z.object({ sessionId: z.string().uuid('Invalid session ID') }),
};
export const createSessionAttachmentSchema = {
  params: sessionAttachmentsSchema.params,
  body: z.object({
    title: z.string().trim().min(1, 'Title is required').max(160),
    description: z.string().trim().max(5000).optional().transform(value => value || null),
    youthIds: multipartYouthIds,
  }).refine(data => new Set(data.youthIds).size === data.youthIds.length, {
    message: 'Youth attachments must be unique',
    path: ['youthIds'],
  }),
};
export const updateSessionAttachmentSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    attachmentId: z.string().uuid('Invalid attachment ID'),
  }),
  body: z.object({
    title: z.string().trim().min(1, 'Title is required').max(160),
    description: z.string().trim().max(5000).nullable().transform(value => value || null),
    youthIds: z.array(z.string().uuid('Invalid youth ID')).max(50),
  }).refine(data => new Set(data.youthIds).size === data.youthIds.length, {
    message: 'Youth attachments must be unique',
    path: ['youthIds'],
  }),
};
export const sessionAttachmentParamsSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    attachmentId: z.string().uuid('Invalid attachment ID'),
  }),
};

export type SetSessionInput = z.infer<typeof createSessionBody> | (z.infer<typeof editSessionBody> & { id: string });
export type SessionTableQuery = z.infer<typeof sessionTableQuerySchema.querystring>;
export type SessionCalendarQuery = z.infer<typeof sessionCalendarQuerySchema.querystring>;
export type SetAttendanceInput = z.infer<typeof saveAttendanceSchema.body>;
export type CreateSessionNoteInput = z.infer<typeof createSessionNoteSchema.body>;
export type UpdateSessionNoteInput = z.infer<typeof updateSessionNoteSchema.body>;
export type CreateSessionAttachmentInput = z.infer<typeof createSessionAttachmentSchema.body>;
export type UpdateSessionAttachmentInput = z.infer<typeof updateSessionAttachmentSchema.body>;
