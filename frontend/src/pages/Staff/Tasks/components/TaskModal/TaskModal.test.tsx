import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';

import TaskModal from './TaskModal';

vi.mock('../../hooks/data/useTaskReferenceData', () => ({
  default: () => ({ staffData: {}, programData: {}, taskData: {} }),
}));

describe('TaskModal', () => {
  it('uses the calendar context without rendering an editable staff control', () => {
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: 'staff-1' },
      onSave: vi.fn().mockResolvedValue(undefined),
    });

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
