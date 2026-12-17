import { z } from 'zod';
import { cursorListFields } from '../../common/validation/queryParams.ts';
import { clockTimeSchema } from '../../common/validation/dateRange.ts';

export const programListQuerySchema = {
  querystring: z.object({
    scope: z.enum(['assigned']).optional(),
    ...cursorListFields(['title'], 'title', 'asc'),
  }),
};

export type ProgramListQuery = z.infer<typeof programListQuerySchema.querystring>;

export const programWeekdaySchema = z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']);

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
};

export type ProgramWeekday = z.infer<typeof programWeekdaySchema>;
export type SetProgramInput = z.infer<typeof setProgramSchema.body>;

export const setProgramCyclesSchema = {
  params: z.object({ programId: z.string().uuid() }),
  body: z.object({
    cycleIds: z.array(z.string().uuid()).max(500).refine(
      values => new Set(values).size === values.length,
      'Cycle IDs must be unique',
    ),
  }).strict(),
};
