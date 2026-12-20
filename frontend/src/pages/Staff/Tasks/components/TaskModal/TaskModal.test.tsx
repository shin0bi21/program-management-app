import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import TaskModal from './TaskModal';

const zoe = makeStaffReference();
const alex = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const robin = makeStaffReference({ id: 'staff-3', firstName: 'Robin', lastName: 'Lee', writable: false });

vi.mock('../../hooks/data/useTaskReferenceData', () => ({
  default: () => ({
    staffData: { data: [zoe, alex, robin] },
    programData: {},
    taskData: {},
  }),
}));

describe('TaskModal', () => {
  it('keeps calendar staff and dates editable and adjusts dates that cross', () => {
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: zoe.id },
      onSave: vi.fn(),
    });

    const staffPicker = screen.getByRole('button', { name: 'Task staff' });
    const startDate = screen.getByLabelText('Start date *');
    const dueDate = screen.getByLabelText('Due date *');
    expect(staffPicker).toHaveTextContent('Zoe Wilson');
    expect(startDate).toHaveValue('2026-08-10');
    expect(dueDate).toHaveValue('2026-08-10');
    expect(dueDate).not.toHaveAttribute('min');
    expect(startDate).toBeRequired();
    expect(dueDate).toBeRequired();

    fireEvent.click(staffPicker);
    expect(screen.queryByRole('menuitemradio', { name: 'Robin Lee' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Alex Morgan' }));
    expect(staffPicker).toHaveTextContent('Alex Morgan');

    fireEvent.change(startDate, { target: { value: '2026-08-12' } });
    expect(dueDate).toHaveValue('2026-08-12');

    fireEvent.change(dueDate, { target: { value: '2026-08-11' } });
    expect(startDate).toHaveValue('2026-08-11');
    fireEvent.change(dueDate, { target: { value: '2026-08-14' } });
    fireEvent.change(startDate, { target: { value: '2026-08-13' } });
    expect(dueDate).toHaveValue('2026-08-14');
  });
});
