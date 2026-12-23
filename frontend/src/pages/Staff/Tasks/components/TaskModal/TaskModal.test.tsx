import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import TaskModal from './TaskModal';

const zoe = makeStaffReference();
const alex = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const robin = makeStaffReference({ id: 'staff-3', firstName: 'Robin', lastName: 'Lee', writable: false });
const programs = [
  { id: '00000000-0000-4000-8000-000000000002', title: 'Soft Skills' },
  { id: '00000000-0000-4000-8000-000000000003', title: 'Mentorship' },
];
const categories = [
  { id: 'session' as const, name: 'Session' },
  { id: 'outreach' as const, name: 'Outreach' },
];

const useProgramCategoryReferences = vi.hoisted(() => vi.fn());
vi.mock('../../../../../common/features/referenceData/hooks/useReferenceData', () => ({
  useProgramCategoryReferences,
  useStaffReferences: () => ({ data: [zoe, alex, robin] }),
  useProgramReferences: () => ({ data: programs }),
}));

describe('TaskModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useProgramCategoryReferences.mockImplementation((programId?: string) => ({
      data: programId ? categories : undefined,
      isLoading: false,
    }));
  });

  it('keeps calendar staff and dates editable and adjusts dates that cross', () => {
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: zoe.id },
      onSave: vi.fn(),
    });

    const staffPicker = screen.getByRole('combobox', { name: 'Task staff' });
    const startDate = screen.getByLabelText('Start date *');
    const dueDate = screen.getByLabelText('Due date *');
    expect(staffPicker).toHaveValue('Zoe Wilson');
    expect(startDate).toHaveValue('2026-08-10');
    expect(dueDate).toHaveValue('2026-08-10');
    expect(dueDate).not.toHaveAttribute('min');
    expect(startDate).toBeRequired();
    expect(dueDate).toBeRequired();

    fireEvent.click(staffPicker);
    expect(screen.queryByRole('option', { name: 'Robin Lee' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Alex Morgan' }));
    expect(staffPicker).toHaveValue('Alex Morgan');

    fireEvent.change(startDate, { target: { value: '2026-08-12' } });
    expect(dueDate).toHaveValue('2026-08-12');

    fireEvent.change(dueDate, { target: { value: '2026-08-11' } });
    expect(startDate).toHaveValue('2026-08-11');
    fireEvent.change(dueDate, { target: { value: '2026-08-14' } });
    fireEvent.change(startDate, { target: { value: '2026-08-13' } });
    expect(dueDate).toHaveValue('2026-08-14');
  });

  it('enables categories only after selecting a program and clears selection when program changes', () => {
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: zoe.id },
      onSave: vi.fn(),
    });

    const categoryPicker = screen.getByRole('combobox', { name: 'Task category' });
    expect(categoryPicker).toBeDisabled();
    expect(categoryPicker).toHaveAttribute('placeholder', 'Select a program first');
    expect(useProgramCategoryReferences).toHaveBeenLastCalledWith('', { enabled: false });

    const programPicker = screen.getByRole('combobox', { name: 'Task program' });
    fireEvent.click(programPicker);
    fireEvent.click(screen.getByRole('option', { name: 'Soft Skills' }));
    expect(useProgramCategoryReferences).toHaveBeenLastCalledWith(programs[0].id, { enabled: true });
    expect(categoryPicker).toBeEnabled();
    expect(categoryPicker).toHaveAttribute('placeholder', 'Select a category');

    fireEvent.click(categoryPicker);
    fireEvent.click(screen.getByRole('option', { name: 'Outreach' }));
    expect(categoryPicker).toHaveValue('Outreach');

    fireEvent.click(programPicker);
    fireEvent.click(screen.getByRole('option', { name: 'Mentorship' }));
    expect(categoryPicker).toHaveValue('');
  });

  it('disables categories and displays an error when loading program categories fails', () => {
    useProgramCategoryReferences.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('offline'),
    });
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: zoe.id },
      onSave: vi.fn(),
    });

    fireEvent.click(screen.getByRole('combobox', { name: 'Task program' }));
    fireEvent.click(screen.getByRole('option', { name: 'Soft Skills' }));

    expect(screen.getByRole('combobox', { name: 'Task category' })).toBeDisabled();
    expect(screen.getByText('Could not load program categories.')).toBeInTheDocument();
  });
});
