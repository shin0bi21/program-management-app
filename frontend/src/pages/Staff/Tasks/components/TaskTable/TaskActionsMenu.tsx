import type { ReactElement } from 'react';
import ActionsMenu from '../../../../../common/components/ActionsMenu/ActionsMenu';
import type { Task, TaskActions } from '../../types';
import { isTaskOpen } from '../../utils/taskCapabilities';

interface TaskActionsMenuProps {
  task: Task;
  actions: Pick<TaskActions, 'setState' | 'edit' | 'delete'>;
}

/**
 * Displays permitted lifecycle, edit, and delete commands for an available task.
 * @param props - Saved task and page-coordinated action callbacks.
 * @example <TaskActionsMenu task={task} actions={actions} />
 */
export default function TaskActionsMenu({
  task,
  actions,
}: TaskActionsMenuProps): ReactElement | null {
  const { setState, edit, delete: deleteTask } = actions;
  if (!task.writable) return null;

  return <ActionsMenu
    ariaLabel={`Actions for ${task.title}`}
    items={[
      ...(isTaskOpen(task) ? [
        { id: 'close', label: 'Close task', onClick: () => void setState(task, 'closed') },
        { id: 'edit', label: 'Edit', onClick: () => edit(task) },
      ] : [{ id: 'reopen', label: 'Reopen task', onClick: () => void setState(task, 'open') }]),
      { id: 'delete', label: 'Delete', variant: 'danger' as const, onClick: () => deleteTask(task) },
    ]}
  />;
}
