import type { HoursCategory } from '../../../../../backend/src/contracts/staff/hours/hours.schemas';
import type { TaskState } from '../../../../../backend/src/contracts/staff/tasks/task.schemas';

export interface Task {
  id: string;
  title: string;
  details: string | null;
  category: HoursCategory;
  categoryLabel: string;
  programId: string;
  program: string;
  state: TaskState;
  status: TaskState;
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
  statuses: TaskState[];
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

export type TaskModalTarget =
  | { mode: 'add'; context: AddTaskFormContext }
  | { mode: 'edit'; task: Task };
