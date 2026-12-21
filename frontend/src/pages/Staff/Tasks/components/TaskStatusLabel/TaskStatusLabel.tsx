import StatusLabel from '../../../../../common/components/StatusLabel/StatusLabel';
import type { Task } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

interface TaskStatusLabelProps {
  task: Task;
}

/**
 * Displays a task's open or closed status and label.
 * @param props - Saved task containing the current display status.
 * @example <TaskStatusLabel task={task} />
 */
export default function TaskStatusLabel({ task }: TaskStatusLabelProps) {
  return <StatusLabel status={task.status} label={task.statusLabel} />;
}
