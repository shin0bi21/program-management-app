import { z } from 'zod';
import { attendanceStatusSchema, sessionTypeSchema } from '../../common/validation/programming.ts';
import { cursorListFields } from '../../common/validation/queryParams.ts';
import { calendarDateSchema, clockTimeSchema, hasOrderedCalendarBounds, hasPairedCalendarBounds } from '../../common/validation/dateRange.ts';

const dateSchema = calendarDateSchema();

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

export const sessionStateSchema = z.enum(['upcoming', 'completed', 'cancelled']);

/** Session details shared by table, calendar, and save responses. */
export const sessionSchema = z.object({
  id: z.string(),
  cycleId: z.string(),
  title: z.string(),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  sessionType: sessionTypeSchema,
  cancelledAt: z.string().nullable(),
  description: z.string().nullable(),
  cycle: z.string(),
  programId: z.string(),
  program: z.string(),
  enrollmentRequired: z.boolean(),
  state: sessionStateSchema,
  movable: z.boolean(),
});

const sessionFields = z.strictObject({
  sessionType: sessionTypeSchema,
  title: z.string().trim().min(1, 'Title is required').max(160),
  date: dateSchema,
  startTime: clockTimeSchema,
  endTime: clockTimeSchema,
  description: z.string().trim().max(5000).nullable().optional(),
});

const sessionId = z.string().uuid('Invalid session ID');

const sessionTimeOrder = {
  check: (data: { startTime?: string; endTime?: string }) => !data.startTime || !data.endTime || data.endTime > data.startTime,
  issue: { message: 'End time must be after start time', path: ['endTime'] },
};

const createSessionBody = sessionFields.partial({ date: true, startTime: true, endTime: true })
  .extend({ programId: z.string().min(1, 'Select a program').uuid('Invalid program ID') })
  .refine(sessionTimeOrder.check, sessionTimeOrder.issue);

const editSessionBody = sessionFields.partial()
  .refine(data => Object.keys(data).length > 0, { message: 'At least one session field is required' })
  .refine(sessionTimeOrder.check, sessionTimeOrder.issue);

export const createSessionSchema = { body: createSessionBody };
export const editSessionSchema = { params: z.object({ sessionId }), body: editSessionBody };

export const sessionStatusFilterSchema = z.enum(['upcoming', 'completed']);

const sessionFilterFields = {
  programIds: commaSeparated(z.string().uuid('Invalid program ID')),
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  sessionTypes: commaSeparated(sessionTypeSchema),
  statuses: commaSeparated(sessionStatusFilterSchema),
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
      status: attendanceStatusSchema,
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
export const sessionNoteParamsSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    noteId: z.string().uuid('Invalid note ID'),
  }),
};
export const sessionNoteCategorySchema = z.enum(['general', 'attendance', 'behaviour', 'achievement'], { error: 'Choose a category' });

export const setSessionNoteSchema = {
  body: z.object({
    category: sessionNoteCategorySchema,
    details: z.string().trim().min(1, 'Note is required').max(5000),
    youthIds: z.array(z.string().uuid('Invalid youth ID')).max(50).default([]),
  }).refine(
    data => new Set(data.youthIds).size === data.youthIds.length,
    { message: 'Youth attachments must be unique', path: ['youthIds'] },
  ),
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
};
export const sessionAttachmentParamsSchema = {
  params: z.object({
    sessionId: z.string().uuid('Invalid session ID'),
    attachmentId: z.string().uuid('Invalid attachment ID'),
  }),
};

export type Session = z.infer<typeof sessionSchema>;
export type CreateSessionInput = z.infer<typeof createSessionBody>;
export type SetSessionInput = CreateSessionInput | z.infer<typeof editSessionBody>;
export type SessionTableQuery = z.infer<typeof sessionTableQuerySchema.querystring>;
export type SessionCalendarQuery = z.infer<typeof sessionCalendarQuerySchema.querystring>;
export type SetSessionAttendanceInput = z.infer<typeof saveAttendanceSchema.body>;
export type SessionStatusFilter = z.infer<typeof sessionStatusFilterSchema>;
export type SessionNoteCategory = z.infer<typeof sessionNoteCategorySchema>;
export type SetSessionNoteInput = z.infer<typeof setSessionNoteSchema.body>;
export type CreateSessionAttachmentInput = z.infer<typeof createSessionAttachmentSchema.body>;
export type SetSessionAttachmentInput = z.infer<typeof setSessionAttachmentSchema.body>;
