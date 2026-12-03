import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeTask } from '../../../../../../tests/factories/task';
import TaskItem from './TaskItem';

const task = makeTask({
  hoursLogged: 1.5,
  loggedHoursByDate: [{ date: '2026-08-10', hours: 1.5 }],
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

describe('TaskItem', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  it('shows task details through the shared calendar-item hover behavior', () => {
    render(<TaskItem task={{ ...task, program: 'Soft Skills', details: 'Prepare activities.' }} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const item = screen.getByRole('button', { name: /Prepare workshop, In Progress, Aug 10, 2026 to Aug 12, 2026.*Open actions/ });
    expect(item).toHaveTextContent('Prepare workshop · Planning / Prep');
    const tooltip = showDetails();
    expect(tooltip).toHaveTextContent('Prepare workshop');
    expect(within(tooltip).getByText('In Progress', { selector: '.status-label' })).toBeInTheDocument();
    expect(tooltip).toHaveTextContent('Planning / Prep');
    expect(tooltip).toHaveTextContent('Soft Skills');
    expect(tooltip).toHaveTextContent('Aug 10, 2026');
    expect(tooltip).toHaveTextContent('Aug 12, 2026');
    expect(tooltip).toHaveTextContent('Logged');
    expect(tooltip).toHaveTextContent('1.5 hours');
    expect(tooltip).toHaveTextContent('Prepare activities.');
  });

  it('shows a dash when the task has no program', () => {
    render(<TaskItem task={task} />);

    const tooltip = showDetails();
    expect(within(tooltip).getByText('—')).toBeInTheDocument();
  });

  it('emits mark complete from the task action menu', () => {
    const onComplete = vi.fn();
    render(<TaskItem task={task} onComplete={onComplete} onEdit={vi.fn()} onDelete={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Prepare workshop.*Open actions/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Set Completed' }));

    expect(onComplete).toHaveBeenCalledOnce();
  });
});
