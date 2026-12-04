import { z } from 'zod';
import { hoursCategorySchema } from './hoursSchemas';
import { cursorListFields } from './listQuerySchemas';
import { calendarDateSchema, hasOrderedCalendarBounds, hasPairedCalendarBounds } from './dateRangeValidation';

const nullableUuid = (message: string) => z.string().uuid(message).nullable().optional().transform(value => value ?? null);

export const taskStateSchema = z.enum(['open', 'closed']);
export const taskStatusSchema = z.enum(['upcoming', 'in_progress', 'overdue', 'closed']);

export const taskParamsSchema = z.object({
  params: z.object({ id: z.string().uuid('Invalid task ID') }),
});

export const assignedTaskQuerySchema = z.object({
  query: z.object({
    staffId: z.string().uuid('Invalid staff ID').optional(),
  }),
});

const commaSeparated = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(value => (
  typeof value === 'string' && value ? value.split(',') : []
), z.array(schema));

const taskFilterFields = {
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  staffIds: commaSeparated(z.string().uuid('Invalid staff ID')),
  programIds: commaSeparated(z.union([z.string().uuid('Invalid program ID'), z.literal('general')])),
  categories: commaSeparated(hoursCategorySchema),
  statuses: commaSeparated(taskStatusSchema),
  search: z.string().trim().max(120).optional().default(''),
};

export const taskListQuerySchema = z.object({
  query: z.object({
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
});

export const taskCalendarQuerySchema = z.object({
  query: z.object({
    ...taskFilterFields,
    start: calendarDateSchema('Start date'),
    end: calendarDateSchema('End date'),
  }).refine(hasOrderedCalendarBounds, {
    message: 'End date must be on or after start date',
    path: ['end'],
  }),
});

export const setTaskSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1, 'Title is required').max(255, 'Title cannot exceed 255 characters'),
    details: z.string().trim().max(2000, 'Details cannot exceed 2000 characters').nullable().optional().transform(value => value || null),
    category: hoursCategorySchema,
    programId: nullableUuid('Invalid program ID'),
    startDate: calendarDateSchema('Start date'),
    dueDate: calendarDateSchema('Due date'),
    staffId: z.string().uuid('Invalid staff ID'),
  }).refine(input => input.startDate <= input.dueDate, {
    path: ['dueDate'],
    message: 'Due date must be on or after start date',
  }),
});

export const updateTaskStateSchema = z.object({
  body: z.object({ state: taskStateSchema }),
});

export const updateTaskPlacementSchema = z.object({
  body: z.object({
    startDate: calendarDateSchema('Start date'),
    dueDate: calendarDateSchema('Due date'),
    staffId: z.string().uuid('Invalid staff ID').optional(),
  }).refine(input => input.startDate <= input.dueDate, {
    path: ['dueDate'],
    message: 'Due date must be on or after start date',
  }),
});

export type AssignedTaskQuery = z.infer<typeof assignedTaskQuerySchema.shape.query>;
export type TaskState = z.infer<typeof taskStateSchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema.shape.query>;
export type TaskCalendarQuery = z.infer<typeof taskCalendarQuerySchema.shape.query>;
export type SetTaskInput = z.infer<typeof setTaskSchema.shape.body>;
export type TaskPlacementInput = z.infer<typeof updateTaskPlacementSchema.shape.body>;
