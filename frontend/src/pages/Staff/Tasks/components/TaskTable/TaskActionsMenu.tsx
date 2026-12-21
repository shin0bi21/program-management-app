import ActionsMenu from '../../../../../common/components/ActionsMenu/ActionsMenu';
import type useTaskActions from '../../hooks/actions/useTaskActions';
import type { Task } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

interface TaskActionsMenuProps {
  task: Task;
  actions: Pick<ReturnType<typeof useTaskActions>, 'setStatus' | 'edit' | 'delete'>;
}

/**
 * Displays permitted lifecycle, edit, and delete commands for an available task.
 * @param props - Saved task and page-coordinated action callbacks.
 * @example <TaskActionsMenu task={task} actions={actions} />
 */
export default function TaskActionsMenu({
  task,
  actions,
}: TaskActionsMenuProps) {
  const { setStatus, edit, delete: deleteTask } = actions;
  if (!task.writable) return null;

  return <ActionsMenu
    ariaLabel={`Actions for ${task.title}`}
    items={[
      task.status === 'open'
        ? { id: 'close', label: 'Close task', onClick: () => void setStatus(task, 'closed') }
        : { id: 'reopen', label: 'Reopen task', onClick: () => void setStatus(task, 'open') },
      { id: 'edit', label: 'Edit', onClick: () => edit(task) },
      { id: 'delete', label: 'Delete', variant: 'danger' as const, onClick: () => deleteTask(task) },
    ]}
  />;
}
