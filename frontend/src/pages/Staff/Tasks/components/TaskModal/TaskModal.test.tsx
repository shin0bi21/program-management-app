import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getProgramCategoryReferences,
  getProgramReferences,
  getStaffReferences,
} from '../../../../../common/features/referenceData/api/referenceData.api';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import TaskModal from './TaskModal';

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramCategoryReferences: vi.fn(), getProgramReferences: vi.fn(), getStaffReferences: vi.fn(),
}));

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

describe('TaskModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStaffReferences).mockResolvedValue([zoe, alex, robin]);
    vi.mocked(getProgramReferences).mockResolvedValue(programs);
    vi.mocked(getProgramCategoryReferences).mockResolvedValue(categories);
  });

  it('keeps calendar staff and dates editable and adjusts dates that cross', async () => {
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: zoe.id },
      onSave: vi.fn(),
    });

    const staffPicker = screen.getByRole('combobox', { name: 'Task staff' });
    const startDate = screen.getByLabelText('Start date *');
    const dueDate = screen.getByLabelText('Due date *');
    await waitFor(() => expect(staffPicker).toHaveValue('Zoe Wilson'));
    expect(getStaffReferences).toHaveBeenCalledWith('tasks', { signal: expect.any(AbortSignal) });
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

  it('enables categories only after selecting a program and clears selection when program changes', async () => {
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: zoe.id },
      onSave: vi.fn(),
    });

    const categoryPicker = screen.getByRole('combobox', { name: 'Task category' });
    expect(categoryPicker).toBeDisabled();
    expect(categoryPicker).toHaveAttribute('placeholder', 'Select a program first');
    expect(getProgramCategoryReferences).not.toHaveBeenCalled();

    const programPicker = await openPrograms();
    fireEvent.click(screen.getByRole('option', { name: 'Soft Skills' }));
    await waitFor(() => expect(categoryPicker).toBeEnabled());
    expect(getProgramReferences).toHaveBeenCalledWith(
      { scope: 'assigned', includeInternal: true },
      { signal: expect.any(AbortSignal) },
    );
    expect(getProgramCategoryReferences).toHaveBeenLastCalledWith(programs[0].id, { signal: expect.any(AbortSignal) });
    expect(categoryPicker).toHaveAttribute('placeholder', 'Select a category');

    fireEvent.click(categoryPicker);
    fireEvent.click(screen.getByRole('option', { name: 'Outreach' }));
    expect(categoryPicker).toHaveValue('Outreach');

    fireEvent.click(programPicker);
    fireEvent.click(screen.getByRole('option', { name: 'Mentorship' }));
    await waitFor(() => expect(categoryPicker).toBeEnabled());
    expect(getProgramCategoryReferences).toHaveBeenLastCalledWith(programs[1].id, { signal: expect.any(AbortSignal) });
    expect(categoryPicker).toHaveValue('');
  });

  it('disables categories and displays an error when loading program categories fails', async () => {
    vi.mocked(getProgramCategoryReferences).mockRejectedValue(new Error('offline'));
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: zoe.id },
      onSave: vi.fn(),
    });

    await openPrograms();
    fireEvent.click(screen.getByRole('option', { name: 'Soft Skills' }));

    expect(await screen.findByText('Could not load program categories.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Task category' })).toBeDisabled();
  });
});

/** Opens the program choices once they have loaded and returns their field. */
async function openPrograms() {
  const programPicker = screen.getByRole('combobox', { name: 'Task program' });
  await waitFor(() => expect(programPicker).toBeEnabled());
  fireEvent.click(programPicker);

  return programPicker;
}
