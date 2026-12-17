import { z } from 'zod';

export const programCycleParams = z.object({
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
