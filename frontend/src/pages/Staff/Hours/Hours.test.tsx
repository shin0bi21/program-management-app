import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageContainer from '../../../common/components/PageContainer/PageContainer';

import { AuthContext, type AuthContextValue } from '../../../auth/authContext';
import { getUser } from '../../../auth/storage';
import { getPreference, setPreference } from '../../../common/features/Preferences/api/preferences.api';
import {
  getCycleReferences,
  getProgramReferences,
  getStaffReferences,
  type StaffReference,
} from '../../../common/features/referenceData/api/referenceData.api';
import { makeHoursItem } from '../../../tests/factories/hours';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import Hours from './Hours';
import type HoursCalendar from './components/HoursCalendar/HoursCalendar';
import type HoursModal from './components/HoursModal/HoursModal';
import type HoursTable from './components/HoursTable/HoursTable';
import type HoursPayPeriodSummary from './components/HoursDashboard/HoursPayPeriodSummary/HoursPayPeriodSummary';
import type HoursCycleSummary from './components/HoursDashboard/HoursCycleSummary/HoursCycleSummary';
import { deleteHours, getHoursReferenceData } from './api/hours.api';
import type { SavedHoursPreferences } from './hooks/preferences/useHoursPreferences';

// Observe the public preferences while retaining the real container's rendering and readiness behavior.
vi.mock('../../../common/components/PageContainer/PageContainer', async importOriginal => {
  const original = await importOriginal<typeof import('../../../common/components/PageContainer/PageContainer')>();
  return { default: vi.fn(original.default) };
});

const children = vi.hoisted(() => ({
  calendar: null as ComponentProps<typeof HoursCalendar> | null,
  table: null as ComponentProps<typeof HoursTable> | null,
  modal: null as ComponentProps<typeof HoursModal> | null,
  payPeriod: null as ComponentProps<typeof HoursPayPeriodSummary> | null,
  cycleSummary: null as ComponentProps<typeof HoursCycleSummary> | null,
}));

// Observe page-owned inputs and invoke child events without implementing child behavior.
vi.mock('./components/HoursCalendar/HoursCalendar', () => ({
  default: (props: ComponentProps<typeof HoursCalendar>) => {
    children.calendar = props;
    return <div data-testid="hours-calendar" />;
  },
}));
vi.mock('./components/HoursTable/HoursTable', () => ({
  default: (props: ComponentProps<typeof HoursTable>) => {
    children.table = props;
    return <div data-testid="hours-table" />;
  },
}));
vi.mock('./components/HoursTable/hooks/useHoursTable', () => ({
  default: () => [],
}));
vi.mock('./components/HoursModal/HoursModal', () => ({
  default: (props: ComponentProps<typeof HoursModal>) => {
    children.modal = props;
    return props.target ? <div role="dialog" aria-label="Hours editor" /> : null;
  },
}));
vi.mock('./components/HoursDashboard/HoursPayPeriodSummary/HoursPayPeriodSummary', () => ({
  default: (props: ComponentProps<typeof HoursPayPeriodSummary>) => {
    children.payPeriod = props;
    return null;
  },
}));
vi.mock('./components/HoursDashboard/HoursCycleSummary/HoursCycleSummary', () => ({
  default: (props: ComponentProps<typeof HoursCycleSummary>) => {
    children.cycleSummary = props;
    return null;
  },
}));
vi.mock('./api/hours.api', () => ({
  getHoursReferenceData: vi.fn(),
  setHours: vi.fn(),
  deleteHours: vi.fn(),
}));
vi.mock('../../../common/features/referenceData/api/referenceData.api', () => ({
  getCycleReferences: vi.fn(), getProgramReferences: vi.fn(), getStaffReferences: vi.fn(),
}));
vi.mock('../../../common/features/Preferences/api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../auth/storage', () => ({ getUser: vi.fn() }));

const preferenceState: { value: Partial<SavedHoursPreferences> } = { value: {} };
const auth: AuthContextValue = {
  isAuthenticated: true, role: 'staff', permissions: ['read:hours', 'write:hours'],
  loading: false, login: vi.fn(), logout: vi.fn(),
};
const staffMember: StaffReference = {
  id: 'staff-1', firstName: 'Zoe', lastName: 'Wilson', name: 'Zoe Wilson', role: 'staff', writable: true,
};
const coworker: StaffReference = {
  id: 'staff-2', firstName: 'Alex', lastName: 'Morgan', name: 'Alex Morgan', role: 'staff', writable: false,
};
const entry = makeHoursItem({ id: 'entry-1', date: '2026-08-09', hours: 2, note: 'Planning meeting' });

describe('Hours', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    Object.assign(children, {
      calendar: null, table: null, modal: null, payPeriod: null, cycleSummary: null,
    });
    auth.role = 'staff';
    auth.permissions = ['read:hours', 'write:hours'];
    preferenceState.value = {
      view: 'calendar',
      filters: { search: '', staffIds: [], programIds: [], categories: [], types: [], cycleIds: ['cycle-1'] },
    };

    vi.mocked(getPreference).mockImplementation(async () => preferenceState.value);
    vi.mocked(setPreference).mockImplementation(async (_key, value) => value);
    vi.mocked(getUser).mockReturnValue({
      id: staffMember.id, firstName: staffMember.firstName, lastName: staffMember.lastName, email: 'zoe@example.com',
    });
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember]);
    vi.mocked(getProgramReferences).mockResolvedValue([{ id: 'program-1', title: 'Soft Skills' }]);
    vi.mocked(getHoursReferenceData).mockResolvedValue({
      categories: [{ id: 'meeting', name: 'Meeting' }],
      types: [{ id: 'regular', name: 'Regular' }],
    });
    vi.mocked(getCycleReferences).mockResolvedValue([{
      id: 'cycle-1', title: 'Summer 2026', startsOn: '2026-07-01', endsOn: '2026-09-01', state: 'active',
    }]);
  });

  // Entry and readiness.
  it('opens the calendar read-only for hours-only readers', async () => {
    renderHours({ ...auth, permissions: ['read:hours'] });

    await screen.findByTestId('hours-calendar');
    expect(children.calendar?.canWrite).toBe(false);
    expect(screen.queryByRole('button', { name: 'Add hours' })).not.toBeInTheDocument();
  });

  it.each(['empty', 'failed'])('does not mount unbounded views when cycles are %s', async state => {
    preferenceState.value.view = 'table';
    if (state === 'empty') vi.mocked(getCycleReferences).mockResolvedValue([]);
    else vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycles failed'));
    renderHours();

    if (state === 'empty') {
      expect(await screen.findByText('No cycles available.')).toBeInTheDocument();
    } else {
      expect(await screen.findByRole('alert')).toHaveTextContent('Could not load program cycles.');
      await waitFor(() => expect(screen.queryByText('Loading page preferences…')).not.toBeInTheDocument());
      expect(screen.queryByText('No cycles available.')).not.toBeInTheDocument();
      expect(screen.queryByText('Cycles unavailable.')).not.toBeInTheDocument();
    }
    expect(screen.queryByTestId('hours-table')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hours-calendar')).not.toBeInTheDocument();
  });

  // Controls and views.
  it('retains selected staff across view and filter changes', async () => {
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember, coworker]);
    renderHours();
    await screen.findByTestId('hours-calendar');
    act(() => pagePreferences().setView!('table'));
    await screen.findByTestId('hours-table');
    const selectedEntry = makeHoursItem({ staffId: coworker.id });
    act(() => children.table!.selection.selectRow(selectedEntry));
    expect(children.table?.selection.selectedRowId).toBe(selectedEntry.id);

    act(() => pagePreferences().search!.apply('missing'));
    await waitFor(() => expect(children.table?.filters.search).toBe('missing'));
    act(() => pagePreferences().setView!('calendar'));

    await screen.findByTestId('hours-calendar');
    expect(children.calendar?.selection.selectedStaff?.id).toBe(coworker.id);
    expect(children.payPeriod?.staff?.id).toBe(coworker.id);
  });

  it('supplies applied filters and the derived cycle bounds to both views', async () => {
    renderHours();
    await screen.findByTestId('hours-calendar');

    act(() => pagePreferences().search!.apply('workshop'));

    await waitFor(() => expect(children.calendar?.filters).toEqual(expect.objectContaining({
      search: 'workshop', cycleIds: ['cycle-1'],
    })));
    expect(children.calendar?.dateRange).toEqual({ start: '2026-07-01', end: '2026-09-01' });

    act(() => pagePreferences().setView!('table'));
    await screen.findByTestId('hours-table');

    expect(children.table?.dateRange).toEqual({ start: '2026-07-01', end: '2026-09-01' });
  });

  // Selection and coordination.
  it('shares staff selection from calendar rows and table entries with both dashboards', async () => {
    auth.role = 'admin';
    vi.mocked(getStaffReferences).mockResolvedValue([{ ...coworker, writable: true }, staffMember]);
    renderHours();
    await screen.findByTestId('hours-calendar');
    expect(children.calendar?.selection.selectedStaff?.id).toBe(staffMember.id);

    act(() => children.calendar!.selection.selectStaff(coworker.id));
    expect(children.payPeriod?.staff?.id).toBe(coworker.id);
    expect(children.cycleSummary?.staff?.id).toBe(coworker.id);
    act(() => pagePreferences().setView!('table'));
    await screen.findByTestId('hours-table');

    act(() => children.table!.selection.selectRow(entry));
    expect(children.payPeriod?.staff?.id).toBe(staffMember.id);
    expect(children.cycleSummary?.staff?.id).toBe(staffMember.id);
  });

  // Commands and dialogs.
  it('wires the page Add menu to the shared entry modal even with no staff options', async () => {
    vi.mocked(getStaffReferences).mockResolvedValue([]);
    renderHours();
    await screen.findByTestId('hours-calendar');

    openAddHours();

    expect(screen.getByRole('dialog', { name: 'Hours editor' })).toBeInTheDocument();
    expect(children.modal?.target).toEqual({ mode: 'add', context: { type: 'regular' } });
  });

  it('wires the delete confirmation modal and shared calendar cache ref', async () => {
    vi.mocked(deleteHours).mockResolvedValue({ message: 'Deleted' });
    renderHours();
    await screen.findByTestId('hours-calendar');
    const calendar = children.calendar!;

    expect(calendar.calendarCacheRef).toBeDefined();

    act(() => calendar.actions.delete(entry));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(deleteHours).toHaveBeenCalledWith(entry.id));
  });
});

/**
 * Opens the Hours route with real page preferences and the scenario's account.
 * @param authValue - Account permissions supplied to the route.
 * @example renderHours() // opens Hours as the default staff member
 */
function renderHours(authValue: AuthContextValue = auth) {
  return renderWithQueryClient(
    <MemoryRouter><AuthContext.Provider value={authValue}><Hours /></AuthContext.Provider></MemoryRouter>,
  );
}

/** Returns the latest page preferences supplied to the real PageContainer.
 * Requires the route to have rendered its container.
 * @example pagePreferences().search?.appliedValue // current domain search text
 */
function pagePreferences() {
  return vi.mocked(PageContainer).mock.lastCall![0].preferences!;
}

/**
 * Opens regular-hours entry through the page-owned Add action.
 * @example openAddHours() // opens the Hours editor with a regular-hours target
 */
function openAddHours() {
  fireEvent.click(screen.getByRole('button', { name: 'Add hours' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Regular Hours' }));
}
