import { z } from 'zod';
import { hoursCategorySchema } from '../hours/hours.schemas.ts';
import { cursorListFields } from '../../common/validation/queryParams.ts';
import { calendarDateSchema, hasOrderedCalendarBounds, hasPairedCalendarBounds } from '../../common/validation/dateRange.ts';

export const taskStateSchema = z.enum(['open', 'closed']);

export const taskParamsSchema = {
  params: z.object({ id: z.string().uuid('Invalid task ID') }),
};

export const assignedTaskQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID').optional(),
  }),
};

const commaSeparated = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(value => (
  typeof value === 'string' && value ? value.split(',') : []
), z.array(schema));

const taskFilterFields = {
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  staffIds: commaSeparated(z.string().uuid('Invalid staff ID')),
  programIds: commaSeparated(z.string().uuid('Invalid program ID')),
  categories: commaSeparated(hoursCategorySchema),
  statuses: commaSeparated(taskStateSchema),
  search: z.string().trim().max(120).optional().default(''),
};

export const taskListQuerySchema = {
  querystring: z.object({
    ...taskFilterFields,
    start: calendarDateSchema('Start date').optional(),
    end: calendarDateSchema('End date').optional(),
    ...cursorListFields(['firstName', 'lastName', 'title', 'category', 'program', 'startDate', 'dueDate', 'status'], 'startDate', 'asc'),
  }).refine(hasPairedCalendarBounds, {
    message: 'Start and end dates must be provided together',
    path: ['end'],
  }).refine(hasOrderedCalendarBounds, {
    message: 'End date must be on or after start date',
    path: ['end'],
  }),
};

export const taskCalendarQuerySchema = {
  querystring: z.object({
    ...taskFilterFields,
    start: calendarDateSchema('Start date'),
    end: calendarDateSchema('End date'),
  }).refine(hasOrderedCalendarBounds, {
    message: 'End date must be on or after start date',
    path: ['end'],
  }),
};

export const setTaskSchema = {
  body: z.object({
    title: z.string().trim().min(1, 'Title is required').max(255, 'Title cannot exceed 255 characters'),
    details: z.string().trim().max(2000, 'Details cannot exceed 2000 characters').nullable().optional().transform(value => value || null),
    category: hoursCategorySchema,
    programId: z.string().min(1, 'Select a program').uuid('Invalid program ID'),
    startDate: calendarDateSchema('Start date'),
    dueDate: calendarDateSchema('Due date'),
    staffId: z.string().min(1, 'Select a staff member').uuid('Invalid staff ID'),
  }).refine(input => input.startDate <= input.dueDate, {
    path: ['dueDate'],
    message: 'Due date must be on or after start date',
  }),
};

export const setTaskStateSchema = {
  body: z.object({ state: taskStateSchema }),
};

export const setTaskPlacementSchema = {
  body: z.object({
    startDate: calendarDateSchema('Start date'),
    dueDate: calendarDateSchema('Due date'),
    staffId: z.string().uuid('Invalid staff ID').optional(),
  }).refine(input => input.startDate <= input.dueDate, {
    path: ['dueDate'],
    message: 'Due date must be on or after start date',
  }),
};

export type AssignedTaskQuery = z.infer<typeof assignedTaskQuerySchema.querystring>;
export type TaskState = z.infer<typeof taskStateSchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema.querystring>;
export type TaskCalendarQuery = z.infer<typeof taskCalendarQuerySchema.querystring>;
export type SetTaskInput = z.infer<typeof setTaskSchema.body>;
export type SetTaskPlacementInput = z.infer<typeof setTaskPlacementSchema.body>;
