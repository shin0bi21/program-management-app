import { z } from 'zod';
import { calendarDateSchema, withCalendarRange } from '../../../../../common/contracts/validation/dateRange.ts';
import { taskFiltersSchema, taskSchema } from '../../common/contracts/task.schemas.ts';

export const taskCalendarQuerySchema = {
  querystring: withCalendarRange(taskFiltersSchema.extend({
    start: calendarDateSchema('Start date'),
    end: calendarDateSchema('End date'),
  })),
  response: { 200: z.array(taskSchema) },
};

export type TaskCalendarQuery = z.infer<typeof taskCalendarQuerySchema.querystring>;
