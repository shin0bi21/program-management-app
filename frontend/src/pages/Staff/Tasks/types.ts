import type { HoursCategory } from '../Hours/types';

// Domain values and types.
export const TASK_STATUSES = ['open', 'closed'] as const;
export type TaskStatus = typeof TASK_STATUSES[number];

export interface Task {
  id: string;
  title: string;
  details: string | null;
  category: HoursCategory;
  categoryLabel: string;
  programId: string;
  program: string;
  state: TaskStatus;
  status: TaskStatus;
  schedule: 'upcoming' | 'in_progress' | 'overdue' | null;
  statusLabel: string;
  startDate: string;
  dueDate: string;
  staffId: string;
  firstName: string;
  lastName: string;
  writable: boolean;
}

// Applied controls shared by task collection views.
export interface TaskFilters {
  cycleIds: string[];
  search: string;
  staffIds: Task['staffId'][];
  programIds: Task['programId'][];
  categories: Task['category'][];
  statuses: TaskStatus[];
}

// Shared table contracts.
export const TASK_TABLE_KEYS = [
  'firstName',
  'lastName',
  'title',
  'category',
  'program',
  'startDate',
  'dueDate',
  'status',
] as const;
export type TaskSortKey = typeof TASK_TABLE_KEYS[number];

// Page state and actions.

export interface TaskCalendarCache {
  upsert: (task: Task) => void;
  remove: (taskId: Task['id']) => void;
}

export type AddTaskFormContext = Partial<Pick<Task, 'startDate' | 'dueDate' | 'staffId'>>;

export type TaskModalState =
  | { mode: 'add'; context: AddTaskFormContext }
  | { mode: 'edit'; task: Task }
  | null;
