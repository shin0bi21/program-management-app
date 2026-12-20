import { z } from 'zod';
import { hoursCategorySchema } from '../../../hours/common/contracts/hours.schemas.ts';
import { optionSchema } from '../../../../referenceData/contracts/referenceData.schemas.ts';
import { calendarDateSchema } from '../../../../../common/contracts/validation/dateRange.ts';

export const taskStatusSchema = z.enum(['open', 'closed']);
export const taskScheduleSchema = z.enum(['upcoming', 'in_progress', 'overdue']);

/** A complete task as every task read and save returns it. */
export const taskSchema = z.object({
  id: z.string(),
  staffId: z.string(),
  title: z.string(),
  programId: z.string(),
  category: hoursCategorySchema,
  startDate: z.string(),
  dueDate: z.string(),
  status: taskStatusSchema,
  details: z.string().nullable(),
  firstName: z.string(),
  lastName: z.string(),
  program: z.string(),
  categoryLabel: z.string(),
  schedule: taskScheduleSchema.nullable(),
  scheduleLabel: z.string().nullable(),
  statusLabel: z.string(),
  writable: z.boolean(),
});

export const taskParamsSchema = {
  params: z.object({ id: z.string().uuid('Invalid task ID') }),
};

export const taskReferenceDataSchema = {
  response: {
    200: z.object({
      categories: z.array(optionSchema(hoursCategorySchema)),
      statuses: z.array(optionSchema(taskStatusSchema)),
      schedules: z.array(optionSchema(taskScheduleSchema)),
    }),
  },
};

const commaSeparated = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(value => (
  typeof value === 'string' && value ? value.split(',') : []
), z.array(schema));

export const taskFiltersSchema = z.object({
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  staffIds: commaSeparated(z.string().uuid('Invalid staff ID')),
  programIds: commaSeparated(z.string().uuid('Invalid program ID')),
  categories: commaSeparated(hoursCategorySchema),
  statuses: commaSeparated(taskStatusSchema),
  search: z.string().trim().max(120).optional().default(''),
});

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
  response: { 200: taskSchema, 201: taskSchema },
};

export const setTaskStatusSchema = {
  body: z.object({ status: taskStatusSchema }),
  response: { 200: taskSchema },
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
  response: { 200: taskSchema },
};

export type Task = z.infer<typeof taskSchema>;
export type TaskReferenceData = z.infer<typeof taskReferenceDataSchema.response[200]>;
export type TaskFilters = z.infer<typeof taskFiltersSchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type SetTaskInput = z.infer<typeof setTaskSchema.body>;
export type SetTaskPlacementInput = z.infer<typeof setTaskPlacementSchema.body>;

export const TASK_STATUS_OPTIONS = [
  { id: 'open', name: 'Open' },
  { id: 'closed', name: 'Closed' },
] satisfies TaskReferenceData['statuses'];

export const TASK_SCHEDULE_OPTIONS = [
  { id: 'upcoming', name: 'Upcoming' },
  { id: 'in_progress', name: 'In Progress' },
  { id: 'overdue', name: 'Overdue' },
] satisfies TaskReferenceData['schedules'];
