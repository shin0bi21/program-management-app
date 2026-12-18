import type { Task } from '../../../../../backend/src/features/staff/tasks/contracts/task.schemas';

export interface TaskCalendarCache {
  upsert: (task: Task) => void;
  remove: (taskId: Task['id']) => void;
}

export type AddTaskFormContext = Partial<Pick<Task, 'startDate' | 'dueDate' | 'staffId'>>;

export type TaskModalTarget =
  | { mode: 'add'; context: AddTaskFormContext }
  | { mode: 'edit'; task: Task };
