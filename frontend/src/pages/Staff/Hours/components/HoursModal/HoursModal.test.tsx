import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getProgramCategoryReferences,
  getProgramReferences,
  getStaffReferences,
} from '../../../../../common/features/referenceData/api/referenceData.api';
import { makeHoursItem } from '../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { setHours } from '../../api/hours.api';
import HoursModal, { type HoursModalProps } from './HoursModal';

vi.mock('../../../../../auth/session', () => ({ useAuth: () => ({ user: { id: zoe.id } }) }));
vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramCategoryReferences: vi.fn(), getProgramReferences: vi.fn(), getStaffReferences: vi.fn(),
}));
vi.mock('../../api/hours.api', () => ({ setHours: vi.fn() }));

const zoe = makeStaffReference({ id: '00000000-0000-4000-8000-000000000001' });
const alex = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const staff = [zoe, alex, makeStaffReference({ id: 'staff-3', firstName: 'Robin', lastName: 'Lee', writable: false })];
const programs = [{ id: '00000000-0000-4000-8000-000000000002', title: 'Soft Skills' }];
const categories = [
  { id: 'session' as const, name: 'Session' },
  { id: 'meeting' as const, name: 'Meeting' },
];
const entry = makeHoursItem({ staffId: zoe.id, programId: programs[0].id });

describe('HoursModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStaffReferences).mockResolvedValue(staff);
    vi.mocked(getProgramReferences).mockResolvedValue(programs);
    vi.mocked(getProgramCategoryReferences).mockResolvedValue(categories);
  });

  it('defaults to the signed-in staff member while keeping the choice editable', async () => {
    openHoursModal();

    const staffPicker = screen.getByRole('combobox', { name: 'Staff member' });
    await waitFor(() => expect(staffPicker).toHaveValue('Zoe Wilson'));
    expect(staffPicker).toBeEnabled();
    expect(getStaffReferences).toHaveBeenCalledWith('hours', { signal: expect.any(AbortSignal) });
  });

  it('prefills the calendar date and staff, and enables Categories only after selecting a program', async () => {
    openHoursModal({ context: { date: '2026-08-18', staffId: zoe.id } });

    expect(screen.getByLabelText('Date')).toHaveValue('2026-08-18');
    const staffPicker = screen.getByRole('combobox', { name: 'Staff member' });
    await waitFor(() => expect(staffPicker).toHaveValue('Zoe Wilson'));
    fireEvent.click(staffPicker);
    expect(screen.queryByRole('option', { name: 'Robin Lee' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Alex Morgan' }));
    expect(staffPicker).toHaveValue('Alex Morgan');

    const categoryPicker = screen.getByRole('combobox', { name: 'Category' });
    expect(categoryPicker).toBeDisabled();
    expect(categoryPicker).toHaveAttribute('placeholder', 'Select a program first');
    expect(getProgramCategoryReferences).not.toHaveBeenCalled();

    const programPicker = screen.getByRole('combobox', { name: 'Program' });
    await waitFor(() => expect(programPicker).toBeEnabled());
    fireEvent.click(programPicker);
    fireEvent.click(screen.getByRole('option', { name: 'Soft Skills' }));
    await waitFor(() => expect(categoryPicker).toBeEnabled());
    expect(getProgramReferences).toHaveBeenCalledWith(
      { scope: 'assigned', includeInternal: true },
      { signal: expect.any(AbortSignal) },
    );
    expect(getProgramCategoryReferences).toHaveBeenCalledExactlyOnceWith(programs[0].id, { signal: expect.any(AbortSignal) });

    fireEvent.click(categoryPicker);
    expect(screen.getByRole('option', { name: 'Session' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Meeting' })).toBeInTheDocument();
  });

  it('saves new hours and hands back the saved entry', async () => {
    const saved = makeHoursItem({ hours: 2, note: 'Planning' });
    vi.mocked(setHours).mockResolvedValue(saved);
    const onSaved = openHoursModal({ context: { date: '2026-08-18', staffId: zoe.id } });

    const programPicker = screen.getByRole('combobox', { name: 'Program' });
    await waitFor(() => expect(programPicker).toBeEnabled());
    fireEvent.click(programPicker);
    fireEvent.click(screen.getByRole('option', { name: 'Soft Skills' }));
    const categoryPicker = screen.getByRole('combobox', { name: 'Category' });
    await waitFor(() => expect(categoryPicker).toBeEnabled());
    fireEvent.click(categoryPicker);
    fireEvent.click(screen.getByRole('option', { name: 'Session' }));
    fireEvent.change(screen.getByLabelText('Hours'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Planning' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setHours).toHaveBeenCalledExactlyOnceWith({
      staffId: zoe.id, programId: programs[0].id, category: 'session', date: '2026-08-18', hours: 2, note: 'Planning',
    }, undefined);
  });

  it('saves edited hours and hands back the saved entry', async () => {
    const saved = { ...entry, note: 'Updated planning' };
    vi.mocked(setHours).mockResolvedValue(saved);
    const onSaved = openHoursModal({ entry });

    fireEvent.change(screen.getByLabelText('Note'), { target: { value: saved.note } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setHours).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ note: saved.note }), entry.id);
  });

  it('keeps the form open and reports nothing when the save fails', async () => {
    vi.mocked(setHours).mockRejectedValue(new Error('offline'));
    const onSaved = openHoursModal({ entry });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

/** Opens the Hours modal with the supplied starting values or entry, and returns its saved callback. */
function openHoursModal(overrides: Omit<HoursModalProps, 'onSaved'> = {}) {
  const onSaved = vi.fn<HoursModalProps['onSaved']>();
  renderOpenModal(HoursModal, { ...overrides, onSaved });
  return onSaved;
}
