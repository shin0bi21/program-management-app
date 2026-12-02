import type { MutableRefObject } from 'react';
import type { ConfirmAction } from '../../../common/components/ConfirmModal/types';
import type { DateRange } from '../../../common/utils/dateRange';
import type { HoursCategory, SaveHoursHandler } from '../Hours/types';
import type { SetTaskInput } from './api/tasks.api';

// Domain values and types.
type TaskState = 'open' | 'completed' | 'cancelled';

export const TASK_STATUSES = [
  'upcoming',
  'in_progress',
  'overdue',
  'completed',
  'cancelled',
] as const;
export type TaskStatus = typeof TASK_STATUSES[number];

export interface TaskDailyHours {
  date: string;
  hours: number;
}

export interface Task {
  id: string;
  title: string;
  details: string | null;
  category: HoursCategory;
  categoryLabel: string;
  programId: string | null;
  program: string | null;
  state: TaskState;
  status: TaskStatus;
  statusLabel: string;
  startDate: string;
  dueDate: string;
  hoursLogged: number;
  loggedHoursByDate: TaskDailyHours[];
  completedAt: string | null;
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
  programIds: NonNullable<Task['programId']>[];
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
export interface TaskActions {
  add: (context: AddTaskFormContext) => void;
  edit: (task: Task) => void;
  delete: (task: Task) => void;
  setState: (task: Task, state: Task['state']) => Promise<void>;
  setTaskRange: (
    task: Task,
    nextRange: DateRange,
    action: 'move' | 'resize',
    staffId?: Task['staffId'],
  ) => Promise<Task | null>;
  taskModal: {
    target: TaskModalState;
    save: (input: SetTaskInput) => Promise<void>;
    close: () => void;
  };
  hoursModal: {
    target: Task | null;
    open: () => void;
    save: SaveHoursHandler;
    close: () => void;
  };
  confirmation: {
    action: ConfirmAction | null;
    close: () => void;
  };
  actionError: string | null;
  calendarCacheRef: MutableRefObject<TaskCalendarCache | null>;
}

export interface TaskCalendarCache {
  upsert: (task: Task) => void;
  remove: (taskId: Task['id']) => void;
}

export type AddTaskFormContext = Partial<Pick<Task, 'startDate' | 'dueDate' | 'staffId'>>;

export type TaskModalState =
  | { mode: 'add'; context: AddTaskFormContext }
  | { mode: 'edit'; task: Task }
  | null;
