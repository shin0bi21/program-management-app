import { z } from 'zod';
import { attendanceStatusSchema } from './validation/programming.ts';
import { calendarDateSchema, clockTimeSchema } from './validation/dateRange.ts';
import { youthProfileSchema } from '../../features/youth/common/contracts/youth.schemas.ts';
import { programCycleAssignmentSchema, programCycleParams } from '../../features/programming/programs/common/contracts/programCycle.schemas.ts';
import { sessionSchema } from '../../features/programming/sessions/common/contracts/session.schemas.ts';
import { sessionNoteSchema } from '../../features/programming/sessions/notes/contracts/sessionNotes.schemas.ts';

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

/** One youth's saved mark and linked notes for a session; the PDF report parses its date and orders by start time. */
const sessionAttendanceSchema = sessionSchema.pick({ id: true, sessionType: true, title: true, cancelledAt: true }).extend({
  date: calendarDateSchema(),
  startTime: clockTimeSchema,
  completed: z.boolean(),
  status: attendanceStatusSchema.nullable(),
  notes: z.string().nullable(),
  sessionNotes: z.array(sessionNoteSchema),
});

const attendanceYouthSchema = youthProfileSchema.pick({ id: true, firstName: true, lastName: true }).extend({
  presentCount: z.number(),
  lateCount: z.number(),
  /** Completed sessions explicitly marked absent or excused. */
  absentCount: z.number(),
  sessions: z.array(sessionAttendanceSchema),
});

/** Saved attendance for one program and its date window, if a cycle covers it. */
const attendanceProgramCycleSchema = programCycleAssignmentSchema.pick({
  programId: true, cycleId: true, program: true, cycle: true, enrollmentRequired: true,
});
const attendanceGroupSchema = z.object({
  programCycle: attendanceProgramCycleSchema.extend({
    cycleId: z.string().nullable(), cycle: z.string().nullable(),
  }),
  averageAttendance: z.number().nullable(),
  youth: z.array(attendanceYouthSchema),
});

const attendanceSchema = z.object({ groups: z.array(attendanceGroupSchema) });

export const programCycleAttendanceSchema = {
  params: programCycleParams,
  querystring: attendanceQuerySchema.omit({ programId: true, cycleId: true }),
  response: { 200: attendanceSchema },
};

export const attendanceReportSchema = {
  params: programCycleParams,
  body: attendanceGroupSchema.extend({ programCycle: attendanceProgramCycleSchema }),
};

export const youthAttendanceSchema = {
  querystring: attendanceQuerySchema.extend({ youthIds: attendanceYouthIdsSchema }),
  response: { 200: attendanceSchema },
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
  response: {
    200: z.object({
      attendance: attendanceSchema,
      updatedYouth: youthProfileSchema.optional(),
      updatedSessions: z.array(sessionSchema).optional(),
      updatedProgramCycle: programCycleAssignmentSchema.optional(),
    }),
  },
};

export type AttendanceQuery = z.infer<typeof attendanceQuerySchema>;
export type Attendance = z.infer<typeof attendanceSchema>;
export type AttendanceGroup = z.infer<typeof attendanceGroupSchema>;
export type AttendanceProgramCycle = z.infer<typeof attendanceProgramCycleSchema>;
export type AttendanceReport = z.infer<typeof attendanceReportSchema.body>;
export type AttendanceYouth = z.infer<typeof attendanceYouthSchema>;
export type SessionAttendance = z.infer<typeof sessionAttendanceSchema>;
export type SetYouthAttendanceInput = z.infer<typeof setAttendanceSchema.body>;
export type SetYouthAttendanceResult = z.infer<typeof setAttendanceSchema.response[200]>;
