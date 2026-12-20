import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getUser } from '../../../../../auth/storage';
import { makeHoursItem } from '../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { getHoursSessions } from './api/hoursModal.api';
import HoursModal, { type HoursModalData } from './HoursModal';

vi.mock('./api/hoursModal.api', () => ({ getHoursSessions: vi.fn() }));
vi.mock('../../../../../auth/storage', () => ({ getUser: vi.fn() }));

const zoe = makeStaffReference();
const alex = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const staff = [zoe, alex, makeStaffReference({ id: 'staff-3', firstName: 'Robin', lastName: 'Lee', writable: false })];
const programs = [{ id: 'program-1', title: 'Soft Skills' }];
const categories = [
  { id: 'session' as const, name: 'Session' },
  { id: 'meeting' as const, name: 'Meeting' },
];

vi.mock('../../hooks/data/useHoursReferenceData', () => ({
  default: () => ({
    staffData: { data: staff },
    programData: { data: programs },
    hoursData: { data: { categories } },
  }),
}));

describe('HoursModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUser).mockReturnValue({ id: zoe.id, firstName: 'Zoe', lastName: 'Wilson', email: 'zoe@example.com' });
    vi.mocked(getHoursSessions).mockResolvedValue([]);
  });

  it('defaults to the signed-in staff member while keeping the choice editable', () => {
    openHoursModal();

    expect(screen.getByRole('button', { name: 'Staff member' })).toHaveTextContent('Zoe Wilson');
    expect(screen.getByRole('button', { name: 'Staff member' })).toBeEnabled();
  });

  it('prefills calendar staff and offers permitted staff and regular-time categories', () => {
    openHoursModal({ context: { date: '2026-08-18', staffId: zoe.id } });

    const staffPicker = screen.getByRole('button', { name: 'Staff member' });
    expect(staffPicker).toHaveTextContent('Zoe Wilson');
    fireEvent.click(staffPicker);
    expect(screen.queryByRole('menuitemradio', { name: 'Robin Lee' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Alex Morgan' }));
    expect(staffPicker).toHaveTextContent('Alex Morgan');

    fireEvent.click(screen.getByRole('button', { name: 'Category' }));
    expect(screen.getByRole('menuitemradio', { name: 'Session' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Meeting' })).toBeInTheDocument();
  });

  it('prefills an editable date and staff picker for calendar session hours', () => {
    openHoursModal({ context: { type: 'session', date: '2026-08-18', staffId: alex.id } });

    expect(screen.getByLabelText('Date')).toHaveValue('2026-08-18');
    expect(screen.getByLabelText('Date')).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Staff member' })).toHaveTextContent('Alex Morgan');
    expect(screen.getByRole('button', { name: 'Staff member' })).toBeEnabled();
  });

  it('clears the old session when the work date changes', async () => {
    const oldSession = { id: '00000000-0000-4000-8000-000000000021', title: 'Leadership', date: '2026-08-18' };
    vi.mocked(getHoursSessions).mockResolvedValueOnce([oldSession]);
    const item = makeHoursItem({ date: oldSession.date, sessionId: oldSession.id });
    openHoursModal({ item });

    expect(screen.getByRole('heading', { name: 'Edit Logged Hours' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Staff member' })).toBeEnabled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Session' })).toHaveTextContent(oldSession.title));

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-08-19' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Select a session')).toBeInTheDocument();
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
