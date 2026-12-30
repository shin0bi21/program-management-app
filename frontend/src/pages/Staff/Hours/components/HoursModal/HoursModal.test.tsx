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
import HoursModal, { type HoursModalProps } from './HoursModal';

vi.mock('../../../../../auth/session', () => ({ useAuth: () => ({ user: { id: zoe.id } }) }));
vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramCategoryReferences: vi.fn(), getProgramReferences: vi.fn(), getStaffReferences: vi.fn(),
}));

const zoe = makeStaffReference({ id: '00000000-0000-4000-8000-000000000001' });
const alex = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const staff = [zoe, alex, makeStaffReference({ id: 'staff-3', firstName: 'Robin', lastName: 'Lee', writable: false })];
const programs = [{ id: '00000000-0000-4000-8000-000000000002', title: 'Soft Skills' }];
const categories = [
  { id: 'session' as const, name: 'Session' },
  { id: 'meeting' as const, name: 'Meeting' },
];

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

  it('prefills calendar staff and enables Categories only after selecting a program', async () => {
    openHoursModal({ context: { date: '2026-08-18', staffId: zoe.id } });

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

  it('keeps calendar date and staff editable', async () => {
    openHoursModal({ context: { date: '2026-08-18', staffId: alex.id } });

    expect(screen.getByLabelText('Date')).toHaveValue('2026-08-18');
    expect(screen.getByLabelText('Date')).toBeEnabled();
    const staffPicker = screen.getByRole('combobox', { name: 'Staff member' });
    await waitFor(() => expect(staffPicker).toHaveValue('Alex Morgan'));
    expect(staffPicker).toBeEnabled();
  });

  it('lets staff edit the work date on a Session-category entry', async () => {
    const entry = makeHoursItem({ staffId: zoe.id, programId: programs[0].id, date: '2026-08-18', category: 'session' });
    const onSave = vi.fn<HoursModalProps['onSave']>().mockResolvedValue(undefined);
    openHoursModal({ entry, onSave });

    expect(screen.getByRole('heading', { name: 'Edit Logged Hours' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Staff member' })).toBeEnabled());

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-08-19' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      staffId: entry.staffId, programId: entry.programId, category: 'session', date: '2026-08-19', hours: entry.hours, note: entry.note,
    }, entry));
  });
});

/** Opens the Hours modal with the supplied draft context or entry. */
function openHoursModal(overrides: Partial<HoursModalProps> = {}) {
  const data: HoursModalProps = {
    context: {},
    onSave: vi.fn<HoursModalProps['onSave']>().mockResolvedValue(undefined),
    ...overrides,
  };
  renderOpenModal(HoursModal, data);
}
