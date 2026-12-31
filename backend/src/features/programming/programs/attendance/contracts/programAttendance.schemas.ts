import { z } from 'zod';
import { sessionTypeSchema } from '../../../../../common/contracts/validation/programming.ts';
import { sessionLinkedYouthSchema } from '../../../sessions/common/contracts/session.schemas.ts';
import { programCycleParams } from '../../common/contracts/programCycle.schemas.ts';

/** One youth in the report, with the finished sessions they attended. */
const programAttendanceYouthSchema = sessionLinkedYouthSchema.extend({
  /** Sessions marked present or late, by type. */
  sessionCounts: z.record(sessionTypeSchema, z.number()),
});

export const programAttendanceSchema = {
  params: programCycleParams,
  response: { 200: z.array(programAttendanceYouthSchema) },
};

export type ProgramAttendanceYouth = z.infer<typeof programAttendanceYouthSchema>;
