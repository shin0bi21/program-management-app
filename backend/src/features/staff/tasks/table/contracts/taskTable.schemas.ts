import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../../../common/contracts/validation/queryParams.ts';
import { calendarDateSchema, hasOrderedCalendarBounds, hasPairedCalendarBounds } from '../../../../../common/contracts/validation/dateRange.ts';
import { taskFiltersSchema, taskSchema } from '../../common/contracts/task.schemas.ts';

export const taskSortKeySchema = z.enum(['firstName', 'lastName', 'title', 'category', 'program', 'startDate', 'dueDate', 'status']);

export const taskListQuerySchema = {
  querystring: taskFiltersSchema.extend({
    start: calendarDateSchema('Start date').optional(),
    end: calendarDateSchema('End date').optional(),
    ...cursorListFields(taskSortKeySchema.options, 'startDate', 'asc'),
  }).refine(hasPairedCalendarBounds, {
    message: 'Start and end dates must be provided together',
    path: ['end'],
  }).refine(hasOrderedCalendarBounds, {
    message: 'End date must be on or after start date',
    path: ['end'],
  }),
  response: { 200: cursorPageSchema(taskSchema) },
};

export type TaskSortKey = z.infer<typeof taskSortKeySchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema.querystring>;
