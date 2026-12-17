import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../common/validation/queryParams.ts';
import { clockTimeSchema } from '../../common/validation/dateRange.ts';
import { youthProfileSchema } from '../../youth/youth.schemas.ts';
import { programCycleAssignmentSchema } from './programCycle.schemas.ts';

export const programWeekdaySchema = z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']);

const programFields = {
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
});

/** Internal programs have no enrollment rule, age range or schedule; the database keeps those null. */
const programTableRowSchema = z.discriminatedUnion('type', [
  programSchema,
  z.object({
    ...programFields,
    type: z.literal('internal'),
    enrollmentRequired: z.null(),
    minAge: z.null(),
    maxAge: z.null(),
    defaultDayOfWeek: z.null(),
    defaultStartTime: z.null(),
    defaultEndTime: z.null(),
  }),
]);

/** A changed program-cycle assignment row, as created or removed. */
const programCycleRowSchema = z.object({ id: z.string(), programId: z.string(), cycleId: z.string() });

/** Assignment rows and youth a program save changed, for the page to reconcile. */
const programCycleChangesSchema = z.object({
  updatedProgramCycles: z.array(programCycleAssignmentSchema),
  createdProgramCycles: z.array(programCycleRowSchema),
  removedProgramCycles: z.array(programCycleRowSchema),
  updatedYouth: z.array(youthProfileSchema),
});

export const programListQuerySchema = {
  querystring: z.object({
    scope: z.enum(['assigned']).optional(),
    ...cursorListFields(['title'], 'title', 'asc'),
  }),
  response: { 200: cursorPageSchema(programTableRowSchema) },
};

export type ProgramListQuery = z.infer<typeof programListQuerySchema.querystring>;

const programBodySchema = z.object({
    title: z.string().trim().min(1, 'Program title is required').max(120),
    description: z.string().trim().max(2000).nullable().optional().transform(value => value || null),
    defaultDayOfWeek: programWeekdaySchema.nullable().default(null),
    defaultStartTime: clockTimeSchema.nullable().default(null),
    defaultEndTime: clockTimeSchema.nullable().default(null),
    enrollmentRequired: z.boolean().default(true),
    minAge: z.number().int().min(0).max(30).nullable().optional(),
    maxAge: z.number().int().min(0).max(30).nullable().optional(),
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
    200: programCycleChangesSchema.extend({ program: programSchema }),
    201: programCycleChangesSchema.extend({ program: programSchema }),
  },
};

export type Program = z.infer<typeof programSchema>;
export type ProgramTableRow = z.infer<typeof programTableRowSchema>;
export type ProgramCycleChanges = z.infer<typeof programCycleChangesSchema>;
export type ProgramWeekday = z.infer<typeof programWeekdaySchema>;
export type SetProgramInput = z.infer<typeof setProgramSchema.body>;
export type SetProgramResult = z.infer<typeof setProgramSchema.response[200]>;

export const setProgramCyclesSchema = {
  params: z.object({ programId: z.string().uuid() }),
  body: z.object({
    cycleIds: z.array(z.string().uuid()).max(500).refine(
      values => new Set(values).size === values.length,
      'Cycle IDs must be unique',
    ),
  }).strict(),
  response: {
    200: programCycleChangesSchema.extend({ programId: z.string(), cycleIds: z.array(z.string()) }),
  },
};

export type SetProgramCyclesResult = z.infer<typeof setProgramCyclesSchema.response[200]>;
