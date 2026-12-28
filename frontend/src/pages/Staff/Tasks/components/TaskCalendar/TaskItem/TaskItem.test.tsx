import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeTask } from '../../../../../../tests/factories/task';
import Item from '../../../../../../common/components/TimelineCalendar/components/Item/Item';
import buildTaskItem from './TaskItem';

const task = makeTask();

describe('TaskItem', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  it('shows task details through the shared calendar-item hover behavior', () => {
    render(<Item id={task.id} {...buildTaskItem({ ...task, program: 'Soft Skills', details: 'Prepare activities.' }, { onEdit: vi.fn(), onDelete: vi.fn() })} />);

    const item = screen.getByRole('button', { name: /Prepare workshop, Open, Aug 10, 2026 to Aug 12, 2026.*Open actions/ });
    expect(item).toHaveTextContent('Prepare workshop · Planning / Prep');
    const tooltip = showDetails();
    expect(tooltip).toHaveTextContent('Prepare workshop');
    expect(within(tooltip).getByText('Open', { selector: '.status-label' })).toBeInTheDocument();
    expect(tooltip).toHaveTextContent('Planning / Prep');
    expect(tooltip).toHaveTextContent('Soft Skills');
    expect(tooltip).toHaveTextContent('Aug 10, 2026');
    expect(tooltip).toHaveTextContent('Aug 12, 2026');
    expect(tooltip).toHaveTextContent('Prepare activities.');
  });

  it('uses the green Closed badge and calendar color for a closed task', () => {
    render(<Item id={task.id} {...buildTaskItem(makeTask({ status: 'closed' }))} />);

    expect(screen.getByRole('button', { name: /Prepare workshop, Closed/ })).toHaveClass('task-item', 'closed');
    expect(within(showDetails()).getByText('Closed')).toHaveClass('text-success');
  });

  it('shows Operations as the program for an internal task', () => {
    render(<Item id={task.id} {...buildTaskItem(task)} />);

    const tooltip = showDetails();
    expect(within(tooltip).getByText('Operations')).toBeInTheDocument();
  });

  it('emits Close task from the task action menu', () => {
    const onCloseTask = vi.fn();
    render(<Item id={task.id} {...buildTaskItem(task, { onCloseTask, onEdit: vi.fn(), onDelete: vi.fn() })} />);

    fireEvent.click(screen.getByRole('button', { name: /Prepare workshop.*Open actions/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close task' }));

    expect(onCloseTask).toHaveBeenCalledOnce();
  });
});

/**
 * Opens the task tooltip after its hover delay.
 * @example showDetails() // the visible task tooltip
 */
function showDetails() {
  fireEvent.mouseEnter(screen.getByRole('button', { name: /Prepare workshop/ }));
  act(() => vi.advanceTimersByTime(120));
  return screen.getByRole('tooltip');
}
