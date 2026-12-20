import { z } from 'zod';
import { cycleStatusSchema } from '../../../referenceData/contracts/referenceData.schemas.ts';
import { youthProfileSchema } from '../../../youth/contracts/youth.schemas.ts';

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

/** A youth eligible for, or already on, one assignment's roster. */
const programRosterYouthSchema = youthProfileSchema.pick({
  id: true,
  firstName: true,
  lastName: true,
  dateOfBirth: true,
  schoolName: true,
}).extend({
  age: z.number().nullable(),
  programCycles: z.array(programCycleKeySchema.extend({ withdrawnOn: z.string().nullable() })),
});

export const programCycleQuerySchema = {
  querystring: z.object({
    programId: z.string().uuid('Invalid program ID').optional(),
    cycleId: z.string().uuid('Invalid cycle ID').optional(),
    scope: z.enum(['all']).optional(),
  }),
  response: { 200: z.array(programCycleAssignmentSchema) },
};

export const programRosterSchema = {
  params: programCycleParams,
  response: { 200: z.array(programRosterYouthSchema) },
};

export const setProgramRosterSchema = {
  params: programCycleParams,
  body: z.object({
    youthIds: z.array(z.string().uuid('Invalid youth ID')).max(500).refine(
      values => new Set(values).size === values.length, 'Youth selections must be unique',
    ),
  }).strict(),
  response: {
    200: z.object({
      programCycle: programCycleAssignmentSchema,
      updatedYouth: z.array(youthProfileSchema),
    }),
  },
};

export type ProgramCycleKey = z.infer<typeof programCycleKeySchema>;
export type ProgramCycleAssignment = z.infer<typeof programCycleAssignmentSchema>;
export type ProgramRosterYouth = z.infer<typeof programRosterYouthSchema>;
export type SetProgramRosterInput = z.infer<typeof setProgramRosterSchema.body>;
export type SetProgramRosterResult = z.infer<typeof setProgramRosterSchema.response[200]>;
export type ProgramCycleQuery = z.infer<typeof programCycleQuerySchema.querystring>;
