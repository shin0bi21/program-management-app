import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../tests/factories/task';
import TaskActionsMenu from './TaskActionsMenu';
import type { Task } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

const menu = vi.hoisted<Pick<ComponentProps<typeof import('../../../../../common/components/ActionsMenu/ActionsMenu').default>, 'items'>>(() => ({ items: [] }));

vi.mock('../../../../../common/components/ActionsMenu/ActionsMenu', () => ({
  default: ({ items }: ComponentProps<typeof import('../../../../../common/components/ActionsMenu/ActionsMenu').default>) => {
    menu.items = items;
    return <div data-testid="task-actions-menu" />;
  },
}));

describe('TaskActionsMenu', () => {
  beforeEach(() => {
    menu.items = [];
  });

  it('does not offer actions for read-only tasks', () => {
    const task = makeTask({ writable: false });
    renderMenu(task);
    expect(screen.queryByTestId('task-actions-menu')).not.toBeInTheDocument();
  });

  it('emits the exact status, edit, and delete commands for their task', () => {
    const openTask = makeTask();
    const { actions, rerender } = renderMenu(openTask);

    action('close').onClick();
    action('edit').onClick();
    expect(actions.setStatus).toHaveBeenNthCalledWith(1, openTask, 'closed');
    expect(actions.edit).toHaveBeenCalledWith(openTask);

    const closedTask = makeTask({ status: 'closed' });
    rerender(<TaskActionsMenu task={closedTask} actions={actions} />);
    action('reopen').onClick();
    action('edit').onClick();
    expect(actions.setStatus).toHaveBeenNthCalledWith(2, closedTask, 'open');
    expect(actions.edit).toHaveBeenNthCalledWith(2, closedTask);

    const untouchedTask = makeTask();
    rerender(<TaskActionsMenu task={untouchedTask} actions={actions} />);
    action('delete').onClick();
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

function action(id: string) {
  const item = menu.items.find(candidate => candidate.id === id);
  if (!item) throw new Error(`Missing task action: ${id}`);
  return item;
}
