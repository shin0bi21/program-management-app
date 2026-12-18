import type { ItemCalendarProps } from '../../../../../../common/components/TimelineCalendar/types';
import Item from '../../../../../../common/components/TimelineCalendar/components/Item/Item';
import { formatShortDate } from '../../../../../../common/utils/date';
import TaskStatusLabel from '../../TaskStatusLabel/TaskStatusLabel';
import type { Task } from '../../../../../../../../backend/src/features/staff/tasks/contracts/task.schemas';
import './TaskItem.css';

interface TaskItemProps<TRow, TItemData> {
  calendar?: ItemCalendarProps<TRow, TItemData>;
  task: Task;
  selected?: boolean;
  onCloseTask?: () => void;
  onReopenTask?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

/**
 * Displays a task's status, assignment dates, and permitted actions.
 * @param props - Saved task, calendar placement, selection, and available commands.
 * @example <TaskItem task={task} selected onEdit={openEditor} />
 */
export default function TaskItem<TRow, TItemData>({
  calendar, task, selected = false, onCloseTask, onReopenTask, onEdit, onDelete,
}: TaskItemProps<TRow, TItemData>) {
  const className = `task-item--${task.schedule ?? task.status}`;
  const startDate = formatShortDate(task.startDate);
  const dueDate = formatShortDate(task.dueDate);

  return <Item
    calendar={calendar}
    id={task.id}
    selected={selected}
    ariaLabel={`${task.title}, ${task.statusLabel}, ${startDate} to ${dueDate}`}
    summary={<>{task.title} · {task.categoryLabel}</>}
    detailTitle={(
      <span className="task-item__detail-title">
        <span>{task.title}</span>
        <span className="task-item__detail-labels">
          <TaskStatusLabel task={task} />
        </span>
      </span>
    )}
    details={[
      { label: 'Program', value: task.program },
      { label: 'Category', value: task.categoryLabel },
      { label: 'Start', value: startDate, sectionStart: true },
      { label: 'End', value: dueDate },
      ...(task.details ? [{ label: 'Notes', value: task.details, multiline: true }] : []),
    ]}
    actions={[
      ...(onCloseTask ? [{ id: 'close', label: 'Close task', onClick: onCloseTask }] : []),
      ...(onReopenTask ? [{ id: 'reopen', label: 'Reopen task', onClick: onReopenTask }] : []),
    ]}
    onEdit={onEdit}
    onDelete={onDelete}
    className={className}
  />;
}
