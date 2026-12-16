import ActionsMenu from '../../../../../common/components/ActionsMenu/ActionsMenu';
import type { Task } from '../../types';
import type useTaskActions from '../../hooks/actions/useTaskActions';

interface TaskActionsMenuProps {
  task: Task;
  actions: Pick<ReturnType<typeof useTaskActions>, 'setState' | 'edit' | 'delete'>;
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
  const { setState, edit, delete: deleteTask } = actions;
  if (!task.writable) return null;

  return <ActionsMenu
    ariaLabel={`Actions for ${task.title}`}
    items={[
      task.state === 'open'
        ? { id: 'close', label: 'Close task', onClick: () => void setState(task, 'closed') }
        : { id: 'reopen', label: 'Reopen task', onClick: () => void setState(task, 'open') },
      { id: 'edit', label: 'Edit', onClick: () => edit(task) },
      { id: 'delete', label: 'Delete', variant: 'danger' as const, onClick: () => deleteTask(task) },
    ]}
  />;
}
