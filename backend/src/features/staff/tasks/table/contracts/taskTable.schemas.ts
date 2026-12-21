import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../../../common/contracts/validation/queryParams.ts';
import { taskFiltersSchema, taskSchema } from '../../common/contracts/task.schemas.ts';

export const taskSortKeySchema = z.enum(['firstName', 'lastName', 'title', 'category', 'program', 'startDate', 'dueDate', 'status']);

export const taskListQuerySchema = {
  querystring: taskFiltersSchema.extend(cursorListFields(taskSortKeySchema.options, 'startDate', 'asc')),
  response: { 200: cursorPageSchema(taskSchema) },
};

export type TaskSortKey = z.infer<typeof taskSortKeySchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema.querystring>;
