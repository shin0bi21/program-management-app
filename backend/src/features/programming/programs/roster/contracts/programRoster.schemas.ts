import { z } from 'zod';
import { youthProfileSchema } from '../../../../youth/common/contracts/youth.schemas.ts';
import { programCycleAssignmentSchema, programCycleKeySchema, programCycleParams } from '../../common/contracts/programCycle.schemas.ts';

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

export type ProgramRosterYouth = z.infer<typeof programRosterYouthSchema>;
export type SetProgramRosterInput = z.infer<typeof setProgramRosterSchema.body>;
export type SetProgramRosterResult = z.infer<typeof setProgramRosterSchema.response[200]>;
