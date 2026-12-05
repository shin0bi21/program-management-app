import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../tests/factories/task';

import TaskModal from './TaskModal';

const staff = [{
  id: 'staff-1',
  firstName: 'Zoe',
  lastName: 'Wilson',
  name: 'Zoe Wilson',
  role: 'staff',
  writable: true,
}];
const programs = [{ id: 'program-soft', title: 'Soft Skills' }];
const categories = [{ id: 'planning_prep' as const, name: 'Planning / Prep' }];

describe('TaskModal', () => {
  it('uses the calendar context without rendering an editable staff control', () => {
    render(<TaskModal
      target={{
        mode: 'add',
        context: {
          startDate: '2026-08-10',
          dueDate: '2026-08-10',
          staffId: 'staff-1',
        },
      }}
      staff={staff}
      programs={programs}
      categories={categories}
      onSave={vi.fn().mockResolvedValue(undefined)}
      onClose={vi.fn()}
    />);

    expect(screen.queryByRole('button', { name: 'Task staff' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Start date *')).toHaveValue('2026-08-10');
    expect(screen.getByLabelText('Due date *')).toHaveValue('2026-08-10');
    expect(screen.getByLabelText('Due date *')).toHaveAttribute('min', '2026-08-10');
    expect(screen.getByLabelText('Start date *')).toBeRequired();
    expect(screen.getByLabelText('Due date *')).toBeRequired();

    fireEvent.change(screen.getByLabelText('Start date *'), { target: { value: '2026-08-12' } });

    expect(screen.getByLabelText('Due date *')).toHaveValue('2026-08-12');
  });

  it('disables modal controls while the task is submitting', async () => {
    render(<TaskModal
      target={{
        mode: 'add',
        context: {
          startDate: '2026-08-10',
          dueDate: '2026-08-14',
          staffId: 'staff-1',
        },
      }}
      staff={staff}
      programs={programs}
      categories={categories}
      onSave={vi.fn(() => new Promise<void>(() => undefined))}
      onClose={vi.fn()}
    />);

    fireEvent.change(screen.getByLabelText('Task title *'), { target: { value: 'Calendar task' } });
    fireEvent.click(screen.getByRole('button', { name: 'Task category' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Planning / Prep' }));
    fireEvent.click(screen.getByRole('button', { name: 'Task program' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Soft Skills' }));
    fireEvent.submit(document.getElementById('task-form')!);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Task program' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Task category' })).toBeDisabled();
    expect(screen.getByLabelText('Start date *')).toBeDisabled();
    expect(screen.getByLabelText('Due date *')).toBeDisabled();
  });

  it('renders the edit dialog with prefilled task fields', () => {
    render(<TaskModal
      target={{
        mode: 'edit',
        task: makeTask({
          title: 'Open task',
          startDate: '2026-08-10',
          dueDate: '2026-08-14',
        }),
      }}
      staff={staff}
      programs={programs}
      categories={categories}
      onSave={vi.fn().mockResolvedValue(undefined)}
      onClose={vi.fn()}
    />);

    expect(screen.getByRole('dialog', { name: 'Edit Task' })).toBeInTheDocument();
    expect(screen.getByLabelText('Task title *')).toHaveValue('Open task');
    expect(screen.getByLabelText('Start date *')).toHaveValue('2026-08-10');
    expect(screen.getByLabelText('Due date *')).toHaveValue('2026-08-14');
  });
});
