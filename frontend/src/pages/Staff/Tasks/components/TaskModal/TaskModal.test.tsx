import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';

import TaskModal from './TaskModal';

const staff = [makeStaffReference()];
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
});
