import type { Task } from '../types';

/**
 * Identifies the state that allows editing and scheduling.
 * @param task - Saved task whose lifecycle state is checked.
 * @example isTaskOpen(task) // false for a closed task
 */
export function isTaskOpen(task: Task): boolean {
  return task.state === 'open';
}
