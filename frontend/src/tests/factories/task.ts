import type { Task } from '../../pages/Staff/Tasks/types';

/**
 * Builds a complete task with scenario overrides and matching closed-state labels.
 * @param overrides - Task fields supplied by the test scenario.
 * @example makeTask({ state: 'closed' }) // a closed task with its matching status
 */
export function makeTask(overrides: Partial<Task> = {}): Task {
  const task: Task = {
    id: 'task-1',
    title: 'Prepare workshop',
    details: null,
    category: 'planning_prep',
    categoryLabel: 'Planning / Prep',
    programId: 'program-1',
    program: 'Operations',
    state: 'open',
    status: 'open',
    schedule: 'in_progress',
    statusLabel: 'Open',
    startDate: '2026-08-10',
    dueDate: '2026-08-12',
    staffId: 'staff-1',
    firstName: 'Zoe',
    lastName: 'Wilson',
    writable: true,
    ...overrides,
  };

  if (task.state === 'closed') {
    task.status = 'closed';
    task.schedule = null;
    task.statusLabel = 'Closed';
  }

  return task;
}
