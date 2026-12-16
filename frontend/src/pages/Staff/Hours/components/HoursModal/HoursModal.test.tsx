import type { ComponentProps } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getUser } from '../../../../../auth/storage';
import { makeHoursItem } from '../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { getHoursSessions } from './api/hoursModal.api';
import HoursModal from './HoursModal';

vi.mock('./api/hoursModal.api', () => ({ getHoursSessions: vi.fn() }));
vi.mock('../../../../../auth/storage', () => ({ getUser: vi.fn() }));

const staff = [
  makeStaffReference(),
  makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' }),
];
const programs = [{ id: 'program-1', title: 'Soft Skills' }];
const categories = [
  { id: 'session' as const, name: 'Session' },
  { id: 'meeting' as const, name: 'Meeting' },
];

describe('HoursModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUser).mockReturnValue({ id: 'staff-1', firstName: 'Zoe', lastName: 'Wilson', email: 'zoe@example.com' });
    vi.mocked(getHoursSessions).mockResolvedValue([]);
  });

  it('defaults to the signed-in staff member while keeping the choice editable', () => {
    renderModal();

    expect(screen.getByRole('button', { name: 'Staff member' })).toHaveTextContent('Zoe Wilson');
    expect(screen.getByRole('button', { name: 'Staff member' })).toBeEnabled();
  });

  it('shows regular-time categories and locks the staff member supplied by the calendar', () => {
    renderModal({ target: { mode: 'add', context: { date: '2026-08-18', staffId: 'staff-1' } } });

    expect(screen.getByRole('button', { name: 'Staff member' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Category' }));
    expect(screen.getByRole('menuitemradio', { name: 'Session' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Meeting' })).toBeInTheDocument();
  });

  it('locks the work date when opened from a calendar cell', () => {
    renderModal({ target: { mode: 'add', context: { type: 'session', date: '2026-08-18', staffId: 'staff-2' } } });

    expect(screen.getByLabelText('Date')).toHaveValue('2026-08-18');
    expect(screen.getByLabelText('Date')).toBeDisabled();
  });

  it('locks the staff member when editing an entry', () => {
    renderModal({ target: { mode: 'edit', item: makeHoursItem({ id: 'entry-1' }) } });

    expect(screen.getByRole('heading', { name: 'Edit Logged Hours' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Staff member' })).toBeDisabled();
  });
});

/**
 * Opens an Hours form with reference choices and the supplied entry context.
 */
function renderModal(overrides: Partial<ComponentProps<typeof HoursModal>> = {}) {
  const props: ComponentProps<typeof HoursModal> = {
    target: { mode: 'add', context: {} },
    staff,
    programs,
    categories,
    onSave: vi.fn().mockResolvedValue(undefined),
    onClose: vi.fn(),
    ...overrides,
  };
  renderWithQueryClient(<HoursModal {...props} />);
  return props;
}
