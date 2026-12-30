import { z } from 'zod';
import { youthProfileSchema } from '../../../../youth/common/contracts/youth.schemas.ts';
import { programCycleKeySchema, programCycleParams } from '../../common/contracts/programCycle.schemas.ts';

/** A youth who can be, or already is, enrolled in one program cycle. */
const programEnrollmentYouthSchema = youthProfileSchema.pick({
  id: true,
  firstName: true,
  lastName: true,
  dateOfBirth: true,
  schoolName: true,
}).extend({
  age: z.number().nullable(),
  programCycles: z.array(programCycleKeySchema.extend({ withdrawnOn: z.string().nullable() })),
});

export const programEnrollmentsSchema = {
  params: programCycleParams,
  response: { 200: z.array(programEnrollmentYouthSchema) },
};

export const setProgramEnrollmentsSchema = {
  params: programCycleParams,
  body: z.object({
    youthIds: z.array(z.string().uuid('Invalid youth ID')).max(500).refine(
      values => new Set(values).size === values.length, 'Youth selections must be unique',
    ),
  }).strict(),
};

export type ProgramEnrollmentYouth = z.infer<typeof programEnrollmentYouthSchema>;
export type SetProgramEnrollmentsInput = z.infer<typeof setProgramEnrollmentsSchema.body>;
