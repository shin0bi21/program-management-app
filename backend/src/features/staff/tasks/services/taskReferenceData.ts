import type { TaskReferenceData } from '../../../../contracts/staff/tasks/task.schemas.ts';

export { HOURS_CATEGORY_OPTIONS as TASK_CATEGORY_OPTIONS } from '../../hours/services/hoursReferenceData.ts';

export const TASK_STATUS_OPTIONS = [
  { id: 'open', name: 'Open' },
  { id: 'closed', name: 'Closed' },
] satisfies TaskReferenceData['statuses'];
