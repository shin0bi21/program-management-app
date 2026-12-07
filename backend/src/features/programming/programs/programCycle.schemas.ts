import { z } from 'zod';
import { SESSION_TYPES } from '../../../common/types/programming.ts';
import { calendarDateSchema } from '../../../common/validation/dateRange.ts';

const dateSchema = calendarDateSchema();
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must use HH:mm');

const programCycleParams = z.object({
  programId: z.string().uuid('Invalid program ID'),
  cycleId: z.string().uuid('Invalid cycle ID'),
});

export const programCycleQuerySchema = {
  querystring: z.object({
    programId: z.string().uuid('Invalid program ID').optional(),
    cycleId: z.string().uuid('Invalid cycle ID').optional(),
    scope: z.enum(['all']).optional(),
  }),
};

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
        sessionType: z.enum(SESSION_TYPES),
        title: z.string(),
        date: dateSchema,
        startTime: timeSchema,
        completed: z.boolean(),
        cancelledAt: z.string().datetime({ offset: true }).nullable(),
        status: z.enum(['present', 'late', 'absent', 'excused']).nullable(),
        sessionNotes: z.array(z.object({
          id: z.string().uuid('Invalid note ID'),
          category: z.enum(['general', 'attendance', 'behaviour', 'achievement']),
          details: z.string().max(5000),
          createdAt: z.string().datetime({ offset: true }),
        })),
      })),
    })),
  }),
};

export const programRosterSchema = {
  params: programCycleParams,
};

export const setProgramRosterSchema = {
  params: programCycleParams,
  body: z.object({
    youthIds: z.array(z.string().uuid('Invalid youth ID')).max(500).refine(
      values => new Set(values).size === values.length, 'Youth selections must be unique',
    ),
  }).strict(),
};

export type SetProgramRosterInput = z.infer<typeof setProgramRosterSchema.body>;
export type ProgramCycleQuery = z.infer<typeof programCycleQuerySchema.querystring>;
export type AttendanceReportInput = z.infer<typeof attendanceReportSchema.body>;
