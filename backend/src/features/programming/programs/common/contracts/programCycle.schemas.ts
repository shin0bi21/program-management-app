import { z } from 'zod';
import { cycleStatusSchema } from '../../../../../common/referenceData/contracts/referenceData.schemas.ts';

export const programCycleParams = z.object({
  programId: z.string().uuid('Invalid program ID'),
  cycleId: z.string().uuid('Invalid cycle ID'),
});

/** The program and cycle pair that names one assignment. */
export const programCycleKeySchema = z.object({
  programId: z.string(),
  cycleId: z.string(),
});

/** A program's assignment to a cycle, with its enrollment and attendance counts. */
export const programCycleAssignmentSchema = programCycleKeySchema.extend({
  program: z.string(),
  enrollmentRequired: z.boolean(),
  minAge: z.number().nullable(),
  maxAge: z.number().nullable(),
  cycle: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  enrolledCount: z.number(),
  uniqueAttendeeCount: z.number(),
  status: cycleStatusSchema,
});

export const programCycleQuerySchema = {
  querystring: z.object({
    programId: z.string().uuid('Invalid program ID').optional(),
    cycleId: z.string().uuid('Invalid cycle ID').optional(),
    scope: z.enum(['all']).optional(),
  }),
  response: { 200: z.array(programCycleAssignmentSchema) },
};

export type ProgramCycleKey = z.infer<typeof programCycleKeySchema>;
export type ProgramCycleAssignment = z.infer<typeof programCycleAssignmentSchema>;
export type ProgramCycleQuery = z.infer<typeof programCycleQuerySchema.querystring>;
