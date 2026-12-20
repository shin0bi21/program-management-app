import { z } from 'zod';
import { calendarDateSchema, hasOrderedCalendarBounds } from '../../../../../common/contracts/validation/dateRange.ts';
import { taskFiltersSchema, taskSchema } from '../../common/contracts/task.schemas.ts';

export const taskCalendarQuerySchema = {
  querystring: taskFiltersSchema.extend({
    start: calendarDateSchema('Start date'),
    end: calendarDateSchema('End date'),
  }).refine(hasOrderedCalendarBounds, {
    message: 'End date must be on or after start date',
    path: ['end'],
  }),
  response: { 200: z.array(taskSchema) },
};

export type TaskCalendarQuery = z.infer<typeof taskCalendarQuerySchema.querystring>;
