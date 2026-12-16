import type { Task } from '../../types';

/** Gets the stable task ID used by the calendar and its buffer. @example getTaskId(task) // task.id */
export function getTaskId(task: Task) {
  return task.id;
}

/** Gets the inclusive dates occupied by a task. @example getTaskRange(task) // { start: task.startDate, end: task.dueDate } */
export function getTaskRange(task: Task) {
  return { start: task.startDate, end: task.dueDate };
}
