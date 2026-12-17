import { z } from 'zod';
import { attendanceStatusSchema, sessionTypeSchema } from '../../common/validation/programming.ts';
import { calendarDateSchema, clockTimeSchema } from '../../common/validation/dateRange.ts';
import { programCycleParams } from '../programs/programCycle.schemas.ts';
import { sessionNoteCategorySchema } from '../sessions/session.schemas.ts';

const dateSchema = calendarDateSchema();

export const attendanceYouthIdsSchema = z.preprocess(value => {
  if (value === '') return [];
  if (typeof value === 'string') return value.split(',');
  return value;
}, z.array(z.string().uuid('Invalid youth ID')).max(250));

export const attendanceQuerySchema = z.object({
  youthIds: attendanceYouthIdsSchema.optional(),
  programId: z.string().uuid('Invalid program ID').optional(),
  cycleId: z.string().uuid('Invalid cycle ID').optional(),
  sessionId: z.string().uuid('Invalid session ID').optional(),
}).strict();

export const programCycleAttendanceSchema = {
  params: programCycleParams,
  querystring: attendanceQuerySchema.omit({ programId: true, cycleId: true }),
};

export const attendanceReportSchema = {
  params: programCycleParams,
  body: z.object({
    programCycle: z.object({
      ...programCycleParams.shape,
      program: z.string().min(1),
      cycle: z.string().min(1),
      enrollmentRequired: z.boolean(),
    }),
    youth: z.array(z.object({
      id: z.string().uuid('Invalid youth ID'),
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      sessions: z.array(z.object({
        id: z.string().uuid('Invalid session ID'),
        sessionType: sessionTypeSchema,
        title: z.string(),
        date: dateSchema,
        startTime: clockTimeSchema,
        completed: z.boolean(),
        cancelledAt: z.string().datetime({ offset: true }).nullable(),
        status: attendanceStatusSchema.nullable(),
        sessionNotes: z.array(z.object({
          id: z.string().uuid('Invalid note ID'),
          category: sessionNoteCategorySchema,
          details: z.string().max(5000),
          createdAt: z.string().datetime({ offset: true }),
        })),
      })),
    })),
  }),
};

export const youthAttendanceSchema = {
  querystring: attendanceQuerySchema.extend({ youthIds: attendanceYouthIdsSchema }),
};

export const setAttendanceSchema = {
  params: z.object({
    id: z.string().uuid('Invalid youth ID'),
    programId: z.string().uuid('Invalid program ID'),
    cycleId: z.string().uuid('Invalid cycle ID'),
  }),
  body: z.object({
    records: z.array(z.object({
      sessionId: z.string().uuid('Invalid session ID'),
      status: attendanceStatusSchema.nullable(),
      notes: z.string().trim().max(5000).nullable().optional(),
    })).max(250).refine(
      records => new Set(records.map(record => record.sessionId)).size === records.length,
      { message: 'Attendance records must contain unique sessions' },
    ),
  }),
};

export type SetYouthAttendanceInput = z.infer<typeof setAttendanceSchema.body>;

export type AttendanceReportInput = z.infer<typeof attendanceReportSchema.body>;
