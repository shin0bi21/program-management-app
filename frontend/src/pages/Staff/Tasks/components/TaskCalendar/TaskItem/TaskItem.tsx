import type { CalendarItem } from '../../../../../../common/components/TimelineCalendar/types';
import { formatShortDate } from '../../../../../../common/utils/date';
import TaskStatusLabel from '../../TaskStatusLabel/TaskStatusLabel';
import type { Task } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import { getTaskRange } from '../hooks/useTaskCalendarData';
import './TaskItem.css';

interface TaskItemOptions {
  onCloseTask?: () => void;
  onReopenTask?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

/**
 * Builds the shared calendar item display and actions for a task.
 * @example buildTaskItem(task, { onEdit: openEditor })
 */
export default function buildTaskItem(
  task: Task,
  { onCloseTask, onReopenTask, onEdit, onDelete }: TaskItemOptions = {},
): CalendarItem {
  const startDate = formatShortDate(task.startDate);
  const dueDate = formatShortDate(task.dueDate);

  return {
    id: task.id,
    ...getTaskRange(task),
    className: `task-item ${task.schedule ?? task.status}`,
    ariaLabel: `${task.title}, ${task.statusLabel}, ${startDate} to ${dueDate}`,
    summary: <>{task.title} · {task.categoryLabel}</>,
    detailTitle: task.title,
    detailBadges: <TaskStatusLabel task={task} />,
    details: [
      { label: 'Program', value: task.program },
      { label: 'Category', value: task.categoryLabel },
      { label: 'Start', value: startDate, sectionStart: true },
      { label: 'End', value: dueDate },
      ...(task.details ? [{ label: 'Notes', value: task.details, multiline: true }] : []),
    ],
    actions: [
      ...(onCloseTask ? [{ id: 'close', label: 'Close task', onClick: onCloseTask }] : []),
      ...(onReopenTask ? [{ id: 'reopen', label: 'Reopen task', onClick: onReopenTask }] : []),
    ],
    onEdit,
    onDelete,
  };
}
