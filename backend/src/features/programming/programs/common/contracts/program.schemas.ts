import { z } from 'zod';
import { clockTimeSchema } from '../../../../../common/contracts/validation/dateRange.ts';
import { programCategorySchema } from '../../../../../common/referenceData/programs/contracts/programCategoryReferenceData.schemas.ts';
import { youthProfileSchema } from '../../../../youth/common/contracts/youth.schemas.ts';
import { programCycleAssignmentSchema, programCycleKeySchema } from './programCycle.schemas.ts';

export const programWeekdaySchema = z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']);

export const programFields = {
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
};

/** A youth program with its enrollment rule, age range and default schedule. */
export const programSchema = z.object({
  ...programFields,
  type: z.literal('youth'),
  enrollmentRequired: z.boolean(),
  minAge: z.number().nullable(),
  maxAge: z.number().nullable(),
  defaultDayOfWeek: programWeekdaySchema.nullable(),
  defaultStartTime: z.string().nullable(),
  defaultEndTime: z.string().nullable(),
  categoryIds: z.array(programCategorySchema),
});

/** Assignment rows and youth updated by a program save. */
const programCycleUpdatesSchema = z.object({
  updatedProgramCycles: z.array(programCycleAssignmentSchema),
  updatedYouth: z.array(youthProfileSchema),
});

/** Assignment rows and youth a program cycle change affected, for the page to reconcile. */
const programCycleChangesSchema = programCycleUpdatesSchema.extend({
  removedProgramCycles: z.array(programCycleKeySchema),
});

const programBodySchema = z.object({
  title: z.string().trim().min(1, 'Program title is required').max(120),
  description: z.string().trim().max(2000).nullable().optional().transform(value => value || null),
  defaultDayOfWeek: programWeekdaySchema.nullable().default(null),
  defaultStartTime: clockTimeSchema.nullable().default(null),
  defaultEndTime: clockTimeSchema.nullable().default(null),
  enrollmentRequired: z.boolean().default(true),
  minAge: z.number().int().min(0).max(30).nullable().optional(),
  maxAge: z.number().int().min(0).max(30).nullable().optional(),
  categoryIds: z.array(programCategorySchema)
    .min(1, 'Select at least one category')
    .refine(values => new Set(values).size === values.length, 'Category IDs must be unique'),
}).strict().superRefine((data, context) => {
  const defaults = [data.defaultDayOfWeek, data.defaultStartTime, data.defaultEndTime];
  if (defaults.some(value => value === null) && defaults.some(value => value !== null)) {
    context.addIssue({
      code: 'custom',
      message: 'Set all three schedule defaults or leave them blank',
      path: ['defaultDayOfWeek'],
    });
  }
  if (data.defaultStartTime !== null && data.defaultEndTime !== null && data.defaultEndTime <= data.defaultStartTime) {
    context.addIssue({ code: 'custom', message: 'End time must be after start time', path: ['defaultEndTime'] });
  }

  const minAge = data.minAge ?? null;
  const maxAge = data.maxAge ?? null;
  if ((minAge === null) !== (maxAge === null)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Minimum and maximum age must both be provided',
      path: minAge === null ? ['minAge'] : ['maxAge'],
    });
  } else if (minAge !== null && maxAge !== null && minAge > maxAge) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Minimum age cannot be greater than maximum age',
      path: ['maxAge'],
    });
  }
});

export const programParamsSchema = {
  params: z.object({ programId: z.string().uuid() }),
};

export const setProgramSchema = {
  body: programBodySchema,
  response: {
    200: programCycleUpdatesSchema.extend({ program: programSchema }),
    201: programCycleUpdatesSchema.extend({ program: programSchema }),
  },
};

export const setProgramCyclesSchema = {
  params: z.object({ programId: z.string().uuid() }),
  body: z.object({
    cycleIds: z.array(z.string().uuid()).max(500).refine(
      values => new Set(values).size === values.length,
      'Cycle IDs must be unique',
    ),
  }).strict(),
  response: { 200: programCycleChangesSchema },
};

export type Program = z.infer<typeof programSchema>;
export type ProgramCycleChanges = z.infer<typeof programCycleChangesSchema>;
export type ProgramCycleUpdates = z.infer<typeof programCycleUpdatesSchema>;
export type ProgramWeekday = z.infer<typeof programWeekdaySchema>;
export type SetProgramInput = z.infer<typeof setProgramSchema.body>;
export type SetProgramResult = z.infer<typeof setProgramSchema.response[200]>;
