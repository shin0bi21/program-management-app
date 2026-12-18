import type { TaskReferenceData } from '../../../../contracts/staff/tasks/task.schemas.ts';

export { HOURS_CATEGORY_OPTIONS as TASK_CATEGORY_OPTIONS } from '../../hours/services/hoursReferenceData.ts';

export const TASK_STATUS_OPTIONS = [
  { id: 'open', name: 'Open' },
  { id: 'closed', name: 'Closed' },
] satisfies TaskReferenceData['statuses'];

export const TASK_SCHEDULE_OPTIONS = [
  { id: 'upcoming', name: 'Upcoming' },
  { id: 'in_progress', name: 'In Progress' },
  { id: 'overdue', name: 'Overdue' },
] satisfies TaskReferenceData['schedules'];
