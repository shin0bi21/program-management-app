import { z } from 'zod';
import { attendanceStatusSchema } from '../../../../../common/contracts/validation/programming.ts';
import { youthProfileSchema } from '../../../../youth/common/contracts/youth.schemas.ts';
import { programCycleAssignmentSchema } from '../../../programs/common/contracts/programCycle.schemas.ts';
import { sessionLinkedYouthSchema, sessionSchema } from '../../common/contracts/session.schemas.ts';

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

export type SessionRosterMember = z.infer<typeof sessionRosterMemberSchema>;
export type SetSessionAttendanceInput = z.infer<typeof saveAttendanceSchema.body>;
export type SetSessionAttendanceResult = z.infer<typeof saveAttendanceSchema.response[200]>;
