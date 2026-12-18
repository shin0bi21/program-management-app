import { z } from 'zod';
import { attendanceStatusSchema, sessionTypeSchema } from '../../../../common/contracts/validation/programming.ts';
import { cursorListFields, cursorPageSchema } from '../../../../common/contracts/validation/queryParams.ts';
import { calendarDateSchema, clockTimeSchema, hasOrderedCalendarBounds, hasPairedCalendarBounds } from '../../../../common/contracts/validation/dateRange.ts';
import { optionSchema } from '../../../referenceData/contracts/referenceData.schemas.ts';
import { youthProfileSchema } from '../../../youth/contracts/youth.schemas.ts';
import { programSchema } from '../../programs/contracts/program.schemas.ts';
import { programCycleAssignmentSchema } from '../../programs/contracts/programCycle.schemas.ts';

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

export const sessionStatusSchema = z.enum(['upcoming', 'completed', 'cancelled']);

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
  status: sessionStatusSchema,
  statusLabel: z.string(),
  movable: z.boolean(),
});

/** A youth linked to a session note or attachment. */
const sessionLinkedYouthSchema = z.object({
  youthId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
});

/** A youth on a session's roster with their saved attendance, if any. */
const sessionRosterMemberSchema = sessionLinkedYouthSchema.extend({
  status: attendanceStatusSchema.nullable(),
  notes: z.string().nullable(),
});

export const sessionNoteCategorySchema = z.enum(['general', 'attendance', 'behaviour', 'achievement'], { error: 'Choose a category' });

/** A session note with its author's display name and linked youth. */
export const sessionNoteSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  category: sessionNoteCategorySchema,
  details: z.string(),
  createdAt: z.string(),
  createdBy: z.string(),
  youth: z.array(sessionLinkedYouthSchema),
});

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

export const sessionReferenceDataSchema = {
  response: {
    200: z.object({
      programs: z.array(programSchema.extend({ nextSessionDate: z.string().nullable() })),
      sessionTypes: z.array(optionSchema(sessionTypeSchema)),
      statuses: z.array(optionSchema(sessionStatusSchema)),
    }),
  },
};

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

export const createSessionSchema = { body: createSessionBody, response: { 201: sessionSchema } };
export const editSessionSchema = { params: z.object({ sessionId }), body: editSessionBody, response: { 200: sessionSchema } };

export const sessionSortKeySchema = z.enum(['program', 'cycle', 'title', 'date', 'time', 'type', 'status']);

const sessionFiltersSchema = z.object({
  programIds: commaSeparated(z.string().uuid('Invalid program ID')),
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  sessionTypes: commaSeparated(sessionTypeSchema),
  statuses: commaSeparated(sessionStatusSchema),
  search: z.string().trim().max(120).optional().default(''),
});

export const sessionTableQuerySchema = {
  querystring: sessionFiltersSchema.extend({
    start: dateSchema.optional(),
    end: dateSchema.optional(),
    ...cursorListFields(sessionSortKeySchema.options, 'date', 'desc'),
  }).refine(hasPairedCalendarBounds, {
    message: 'Session range requires both start and end',
    path: ['end'],
  }).refine(hasOrderedCalendarBounds, {
    message: 'Session range end must be on or after start',
    path: ['end'],
  }),
  response: { 200: cursorPageSchema(sessionSchema) },
};

export const sessionCalendarQuerySchema = {
  querystring: sessionFiltersSchema.extend({
    start: calendarDateSchema('Start date'),
    end: calendarDateSchema('End date'),
  }).refine(hasOrderedCalendarBounds, {
    message: 'Session range end must be on or after start',
    path: ['end'],
  }),
  response: { 200: z.array(sessionSchema) },
};

export const sessionRosterSchema = {
  params: z.object({ sessionId: z.string() }),
  response: { 200: z.array(sessionRosterMemberSchema) },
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
  // Youth and cycle rows are left out when the user cannot read them.
  response: {
    200: z.object({
      roster: z.array(sessionRosterMemberSchema),
      session: sessionSchema,
      updatedYouth: z.array(youthProfileSchema).optional(),
      updatedProgramCycle: programCycleAssignmentSchema.optional(),
    }),
  },
};

export const deleteSessionSchema = {
  params: z.object({ sessionId: z.string().uuid() }),
  // Cycle rows are left out when the user cannot read programs.
  response: {
    200: z.object({
      id: z.string(),
      updatedProgramCycles: z.array(programCycleAssignmentSchema).optional(),
    }),
  },
};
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

export type Session = z.infer<typeof sessionSchema>;
export type SessionFilters = z.infer<typeof sessionFiltersSchema>;
export type SessionSortKey = z.infer<typeof sessionSortKeySchema>;
export type SessionReferenceData = z.infer<typeof sessionReferenceDataSchema.response[200]>;
export type SessionRosterMember = z.infer<typeof sessionRosterMemberSchema>;
export type SessionNote = z.infer<typeof sessionNoteSchema>;
export type SessionAttachment = z.infer<typeof sessionAttachmentSchema>;
export type SetSessionAttendanceResult = z.infer<typeof saveAttendanceSchema.response[200]>;
export type DeleteSessionResult = z.infer<typeof deleteSessionSchema.response[200]>;
export type CreateSessionInput = z.infer<typeof createSessionBody>;
export type SetSessionInput = CreateSessionInput | z.infer<typeof editSessionBody>;
export type SessionTableQuery = z.infer<typeof sessionTableQuerySchema.querystring>;
export type SessionCalendarQuery = z.infer<typeof sessionCalendarQuerySchema.querystring>;
export type SetSessionAttendanceInput = z.infer<typeof saveAttendanceSchema.body>;
export type SessionNoteCategory = z.infer<typeof sessionNoteCategorySchema>;
export type SetSessionNoteInput = z.infer<typeof setSessionNoteSchema.body>;
export type CreateSessionAttachmentInput = z.infer<typeof createSessionAttachmentSchema.body>;
export type SetSessionAttachmentInput = z.infer<typeof setSessionAttachmentSchema.body>;
