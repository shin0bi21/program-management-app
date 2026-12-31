import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getProgramCategoryReferences,
  getProgramReferences,
  getStaffReferences,
} from '../../../../../common/features/referenceData/api/referenceData.api';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { makeTask } from '../../../../../tests/factories/task';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { setTask } from '../../api/tasks.api';
import TaskModal, { type TaskModalProps } from './TaskModal';

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramCategoryReferences: vi.fn(), getProgramReferences: vi.fn(), getStaffReferences: vi.fn(),
}));
vi.mock('../../api/tasks.api', () => ({ setTask: vi.fn() }));

const zoe = makeStaffReference();
const alex = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const robin = makeStaffReference({ id: 'staff-3', firstName: 'Robin', lastName: 'Lee', writable: false });
const programs = [{ id: '00000000-0000-4000-8000-000000000002', title: 'Soft Skills' }];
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
      onSaved: vi.fn(),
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

  it('enables categories only after selecting a program', async () => {
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: zoe.id },
      onSaved: vi.fn(),
    });

    const categoryPicker = screen.getByRole('combobox', { name: 'Task category' });
    expect(categoryPicker).toBeDisabled();
    expect(categoryPicker).toHaveAttribute('placeholder', 'Select a program first');
    expect(getProgramCategoryReferences).not.toHaveBeenCalled();

    await openPrograms();
    fireEvent.click(screen.getByRole('option', { name: 'Soft Skills' }));
    await waitFor(() => expect(categoryPicker).toBeEnabled());
    expect(getProgramReferences).toHaveBeenCalledWith(
      { scope: 'assigned', includeInternal: true },
      { signal: expect.any(AbortSignal) },
    );
    expect(getProgramCategoryReferences).toHaveBeenLastCalledWith(programs[0].id, { signal: expect.any(AbortSignal) });
    expect(categoryPicker).toHaveAttribute('placeholder', 'Select a category');

    fireEvent.click(categoryPicker);
    expect(screen.getByRole('option', { name: 'Outreach' })).toBeInTheDocument();
  });

  it('disables categories and displays an error when loading program categories fails', async () => {
    vi.mocked(getProgramCategoryReferences).mockRejectedValue(new Error('offline'));
    renderOpenModal(TaskModal, {
      context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: zoe.id },
      onSaved: vi.fn(),
    });

    await openPrograms();
    fireEvent.click(screen.getByRole('option', { name: 'Soft Skills' }));

    expect(await screen.findByText('Could not load program categories.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Task category' })).toBeDisabled();
  });

  it('saves a new task and hands back the saved record', async () => {
    const saved = makeTask({ title: 'New workshop' });
    vi.mocked(setTask).mockResolvedValue(saved);
    const context = { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: '00000000-0000-4000-8000-000000000001' };
    const onSaved = vi.fn<TaskModalProps['onSaved']>();
    renderOpenModal(TaskModal, { context, onSaved });

    fireEvent.change(screen.getByLabelText('Title *'), { target: { value: saved.title } });
    await openPrograms();
    fireEvent.click(screen.getByRole('option', { name: 'Soft Skills' }));
    const categoryPicker = screen.getByRole('combobox', { name: 'Task category' });
    await waitFor(() => expect(categoryPicker).toBeEnabled());
    fireEvent.click(categoryPicker);
    fireEvent.click(screen.getByRole('option', { name: 'Session' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setTask).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ ...context, title: saved.title, programId: programs[0].id, category: 'session' }),
      undefined,
    );
  });

  it('saves an edited task and hands back the saved record', async () => {
    const saved = makeTask({ title: 'Updated workshop' });
    vi.mocked(setTask).mockResolvedValue(saved);
    const { onSaved, task } = openEdit();

    fireEvent.change(screen.getByLabelText('Title *'), { target: { value: saved.title } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setTask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: saved.title }), task.id);
  });

  it('keeps the form open and reports nothing when the save fails', async () => {
    vi.mocked(setTask).mockRejectedValue(new Error('offline'));
    const { onSaved } = openEdit();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

/** Opens a saved task whose IDs pass the contract. */
function openEdit() {
  const task = makeTask({ programId: programs[0].id, staffId: '00000000-0000-4000-8000-000000000001' });
  const onSaved = vi.fn<TaskModalProps['onSaved']>();
  renderOpenModal(TaskModal, { task, onSaved });
  return { onSaved, task };
}

/** Opens the program choices once they have loaded. */
async function openPrograms() {
  const programPicker = screen.getByRole('combobox', { name: 'Task program' });
  await waitFor(() => expect(programPicker).toBeEnabled());
  fireEvent.click(programPicker);
}
