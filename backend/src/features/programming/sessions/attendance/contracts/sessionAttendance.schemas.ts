import { z } from 'zod';
import { sessionLinkedYouthSchema } from '../../common/contracts/session.schemas.ts';

/** Attendance marks recorded for a youth at a session. */
const attendanceStatusSchema = z.enum(['present', 'absent', 'late', 'excused']);

/** A youth on a session's roster with their saved attendance, if any. */
const sessionRosterMemberSchema = sessionLinkedYouthSchema.extend({
  status: attendanceStatusSchema.nullable(),
  notes: z.string().nullable(),
});

export const sessionRosterSchema = {
  params: z.object({ sessionId: z.string().uuid('Invalid session ID') }),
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
};

export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;
export type SessionRosterMember = z.infer<typeof sessionRosterMemberSchema>;
export type SetSessionAttendanceInput = z.infer<typeof saveAttendanceSchema.body>;
