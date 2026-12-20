import type { Task } from '../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

/**
 * Builds a complete task with scenario overrides and matching closed fields.
 * @param overrides - Task fields supplied by the test scenario.
 * @example makeTask({ status: 'closed' }) // a closed task with no schedule and a Closed label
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
    status: 'open',
    schedule: 'in_progress',
    scheduleLabel: 'In Progress',
    statusLabel: 'Open',
    startDate: '2026-08-10',
    dueDate: '2026-08-12',
    staffId: 'staff-1',
    firstName: 'Zoe',
    lastName: 'Wilson',
    writable: true,
    ...overrides,
  };

  if (task.status === 'closed') {
    task.schedule = null;
    task.scheduleLabel = null;
    task.statusLabel = 'Closed';
  }

  return task;
}
