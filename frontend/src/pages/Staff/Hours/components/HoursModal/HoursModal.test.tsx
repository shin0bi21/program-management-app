import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getUser } from '../../../../../auth/storage';
import { makeHoursItem } from '../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import HoursModal, { type HoursModalData } from './HoursModal';

vi.mock('../../../../../auth/storage', () => ({ getUser: vi.fn() }));

const zoe = makeStaffReference({ id: '00000000-0000-4000-8000-000000000001' });
const alex = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const staff = [zoe, alex, makeStaffReference({ id: 'staff-3', firstName: 'Robin', lastName: 'Lee', writable: false })];
const programs = [{ id: '00000000-0000-4000-8000-000000000002', title: 'Soft Skills' }];
const categories = [
  { id: 'session' as const, name: 'Session' },
  { id: 'meeting' as const, name: 'Meeting' },
];

const useProgramCategoryReferences = vi.hoisted(() => vi.fn());
vi.mock('../../../../../common/features/referenceData/hooks/useReferenceData', () => ({
  useProgramCategoryReferences,
  useStaffReferences: () => ({ data: staff }),
  useProgramReferences: () => ({ data: programs }),
}));

describe('HoursModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUser).mockReturnValue({ id: zoe.id, firstName: 'Zoe', lastName: 'Wilson', email: 'zoe@example.com' });
    useProgramCategoryReferences.mockImplementation((programId?: string) => ({
      data: programId ? categories : undefined,
      isLoading: false,
    }));
  });

  it('defaults to the signed-in staff member while keeping the choice editable', () => {
    openHoursModal();

    expect(screen.getByRole('button', { name: 'Staff member' })).toHaveTextContent('Zoe Wilson');
    expect(screen.getByRole('button', { name: 'Staff member' })).toBeEnabled();
  });

  it('prefills calendar staff and enables Categories only after selecting a program', () => {
    openHoursModal({ context: { date: '2026-08-18', staffId: zoe.id } });

    const staffPicker = screen.getByRole('button', { name: 'Staff member' });
    expect(staffPicker).toHaveTextContent('Zoe Wilson');
    fireEvent.click(staffPicker);
    expect(screen.queryByRole('menuitemradio', { name: 'Robin Lee' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Alex Morgan' }));
    expect(staffPicker).toHaveTextContent('Alex Morgan');

    const categoryPicker = screen.getByRole('button', { name: 'Category' });
    expect(categoryPicker).toBeDisabled();
    expect(categoryPicker).toHaveTextContent('Select a program first');

    fireEvent.click(screen.getByRole('button', { name: 'Program' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Soft Skills' }));
    expect(useProgramCategoryReferences).toHaveBeenLastCalledWith(programs[0].id, { enabled: true });
    expect(categoryPicker).toBeEnabled();

    fireEvent.click(categoryPicker);
    expect(screen.getByRole('menuitemradio', { name: 'Session' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Meeting' })).toBeInTheDocument();
  });

  it('keeps calendar date and staff editable', () => {
    openHoursModal({ context: { date: '2026-08-18', staffId: alex.id } });

    expect(screen.getByLabelText('Date')).toHaveValue('2026-08-18');
    expect(screen.getByLabelText('Date')).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Staff member' })).toHaveTextContent('Alex Morgan');
    expect(screen.getByRole('button', { name: 'Staff member' })).toBeEnabled();
  });

  it('lets staff edit the work date on a Session-category entry', async () => {
    const item = makeHoursItem({ staffId: zoe.id, programId: programs[0].id, date: '2026-08-18', category: 'session' });
    const onSave = vi.fn<HoursModalData['onSave']>().mockResolvedValue(undefined);
    openHoursModal({ item, onSave });

    expect(screen.getByRole('heading', { name: 'Edit Logged Hours' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Staff member' })).toBeEnabled();

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-08-19' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      staffId: item.staffId, programId: item.programId, category: 'session', date: '2026-08-19', hours: item.hours, note: item.note,
    }, item));
  });
});

/** Opens the Hours modal with the supplied draft context or entry. */
function openHoursModal(overrides: Partial<HoursModalData> = {}) {
  const data: HoursModalData = {
    context: {},
    onSave: vi.fn<HoursModalData['onSave']>().mockResolvedValue(undefined),
    ...overrides,
  };
  renderOpenModal(HoursModal, data);
}
