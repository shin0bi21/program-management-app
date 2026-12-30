import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../tests/factories/task';
import TaskActionsMenu from './TaskActionsMenu';
import type { Task } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

describe('TaskActionsMenu', () => {
  it('does not offer actions for read-only tasks', () => {
    const task = makeTask({ writable: false });
    renderMenu(task);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('emits the exact status, edit, and delete commands for their task', () => {
    const openTask = makeTask();
    const { actions, rerender } = renderMenu(openTask);

    chooseAction('Close task');
    chooseAction('Edit');
    expect(actions.setStatus).toHaveBeenNthCalledWith(1, openTask, 'closed');
    expect(actions.edit).toHaveBeenCalledWith(openTask);

    const closedTask = makeTask({ status: 'closed' });
    rerender(<TaskActionsMenu task={closedTask} actions={actions} />);
    chooseAction('Reopen task');
    chooseAction('Edit');
    expect(actions.setStatus).toHaveBeenNthCalledWith(2, closedTask, 'open');
    expect(actions.edit).toHaveBeenNthCalledWith(2, closedTask);

    const untouchedTask = makeTask();
    rerender(<TaskActionsMenu task={untouchedTask} actions={actions} />);
    chooseAction('Delete');
    expect(actions.delete).toHaveBeenCalledWith(untouchedTask);
  });
});

function renderMenu(task: Task) {
  const actions = {
    setStatus: vi.fn().mockResolvedValue(undefined),
    edit: vi.fn(),
    delete: vi.fn(),
  };
  const rendered = render(<TaskActionsMenu task={task} actions={actions} />);

  return { ...rendered, actions };
}

/**
 * Opens the task's row menu and clicks one of its actions.
 * @param label - Visible action name.
 * @example chooseAction('Edit')
 */
function chooseAction(label: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Actions for Prepare workshop' }));
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}
