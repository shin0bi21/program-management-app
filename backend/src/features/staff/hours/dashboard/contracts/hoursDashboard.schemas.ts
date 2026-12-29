import { z } from 'zod';
import { calendarDateSchema } from '../../../../../common/contracts/validation/dateRange.ts';
import { programCategorySchema } from '../../../../../common/referenceData/programs/contracts/programCategoryReferenceData.schemas.ts';

/** Category totals, largest first. */
const hoursBreakdownSchema = z.array(z.object({ category: programCategorySchema, categoryLabel: z.string(), hours: z.number() }));

export const hoursCycleSummaryQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID'),
    cycleId: z.string().uuid('Invalid cycle ID'),
  }),
  response: {
    200: z.object({ periodCount: z.number(), averageHours: z.number(), breakdown: hoursBreakdownSchema }),
  },
};

export const hoursPayPeriodQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID'),
    date: calendarDateSchema().optional(),
  }),
  response: {
    200: z.object({ periodStart: z.string(), periodEnd: z.string(), totalHours: z.number(), breakdown: hoursBreakdownSchema }),
  },
};

export type HoursCycleSummary = z.infer<typeof hoursCycleSummaryQuerySchema.response[200]>;
export type HoursPayPeriod = z.infer<typeof hoursPayPeriodQuerySchema.response[200]>;
export type HoursCycleSummaryQuery = z.infer<typeof hoursCycleSummaryQuerySchema.querystring>;
export type HoursPayPeriodQuery = z.infer<typeof hoursPayPeriodQuerySchema.querystring>;
