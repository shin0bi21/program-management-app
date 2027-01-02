import type { ComponentProps } from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageContainer from '../../../common/components/PageContainer/PageContainer';

import { getAuditEdits } from '../../../common/features/Audit/components/AuditDashboard/api/audit.api';
import { getPreference, setPreference } from '../../../common/features/Preferences/account/api/preferences.api';
import {
  getCycleReferences,
  getProgramReferences,
  getStaffReferences,
} from '../../../common/features/referenceData/api/referenceData.api';
import { makeCycle } from '../../../tests/factories/cycle';
import { makeHoursItem } from '../../../tests/factories/hours';
import { makeStaffReference } from '../../../tests/factories/staff';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import Hours from './Hours';
import type HoursCalendar from './components/HoursCalendar/HoursCalendar';
import type HoursTable from './components/HoursTable/HoursTable';
import type HoursPayPeriodDashboard from './components/HoursDashboard/HoursPayPeriodDashboard/HoursPayPeriodDashboard';
import type HoursCycleDashboard from './components/HoursDashboard/HoursCycleDashboard/HoursCycleDashboard';
import { getHoursReferenceData } from './api/hours.api';
import type { PreferenceValue } from '../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';

// Observe the public preferences while retaining the real container's rendering and readiness behavior.
vi.mock('../../../common/components/PageContainer/PageContainer', async importOriginal => {
  const original = await importOriginal<typeof import('../../../common/components/PageContainer/PageContainer')>();
  return { default: vi.fn(original.default) };
});

const children = vi.hoisted(() => ({
  calendar: null as ComponentProps<typeof HoursCalendar> | null,
  table: null as ComponentProps<typeof HoursTable> | null,
  payPeriod: null as ComponentProps<typeof HoursPayPeriodDashboard> | null,
  cycleSummary: null as ComponentProps<typeof HoursCycleDashboard> | null,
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
vi.mock('./components/HoursDashboard/HoursPayPeriodDashboard/HoursPayPeriodDashboard', () => ({
  default: (props: ComponentProps<typeof HoursPayPeriodDashboard>) => {
    children.payPeriod = props;
    return null;
  },
}));
vi.mock('./components/HoursDashboard/HoursCycleDashboard/HoursCycleDashboard', () => ({
  default: (props: ComponentProps<typeof HoursCycleDashboard>) => {
    children.cycleSummary = props;
    return null;
  },
}));
vi.mock('../../../common/features/Audit/components/AuditDashboard/api/audit.api', () => ({ getAuditEdits: vi.fn() }));
vi.mock('./api/hours.api', () => ({ getHoursReferenceData: vi.fn() }));
vi.mock('../../../common/features/referenceData/api/referenceData.api', () => ({
  getCycleReferences: vi.fn(), getProgramReferences: vi.fn(), getStaffReferences: vi.fn(),
}));
vi.mock('../../../common/features/Preferences/account/api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../auth/session', () => ({ useAuth: () => auth }));

const preferenceState: { value: PreferenceValue | null } = { value: null };
const staffMember = makeStaffReference();
const auth = {
  user: { id: staffMember.id }, role: 'staff',
};
const coworker = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan', writable: false });
const entry = makeHoursItem({ id: 'entry-1', date: '2026-08-09', hours: 2, note: 'Planning meeting' });

describe('Hours', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    auth.role = 'staff';
    Object.assign(children, {
      calendar: null, table: null, payPeriod: null, cycleSummary: null,
    });
    preferenceState.value = {
      search: '',
      filters: { staffIds: [], programIds: [], categories: [], cycleIds: ['cycle-1'] },
    };

    vi.mocked(getPreference).mockImplementation(async () => preferenceState.value);
    vi.mocked(setPreference).mockImplementation(async (_key, value) => value);
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember]);
    vi.mocked(getProgramReferences).mockResolvedValue([{ id: 'program-1', title: 'Soft Skills' }]);
    vi.mocked(getHoursReferenceData).mockResolvedValue({
      categories: [{ id: 'meeting', name: 'Meeting' }],
    });
    vi.mocked(getCycleReferences).mockResolvedValue([makeCycle()]);
    vi.mocked(getAuditEdits).mockResolvedValue([]);
  });

  // Entry and readiness.
  it.each(['empty', 'failed'])('keeps both views available when cycles are %s', async state => {
    if (state === 'empty') vi.mocked(getCycleReferences).mockResolvedValue([]);
    else vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycles failed'));
    renderHours();

    await waitFor(() => expect(children.calendar?.ready).toBe(true));
    expect(children.calendar?.dateRange).toBeUndefined();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load program cycles.');
    act(() => pagePreferences().setView!('table'));
    expect(await screen.findByTestId('hours-table')).toBeInTheDocument();
  });

  it('shows the audit history only to administrators', async () => {
    renderHours();
    await screen.findByTestId('hours-calendar');

    expect(screen.queryByRole('article', { name: 'Audit History' })).not.toBeInTheDocument();
  });

  // Controls and views.
  it('retains selected staff across view and filter changes', async () => {
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember, coworker]);
    renderHours();
    await screen.findByTestId('hours-calendar');
    act(() => pagePreferences().setView!('table'));
    await screen.findByTestId('hours-table');
    const selectedEntry = makeHoursItem({ staffId: coworker.id });
    act(() => children.table!.selection.selectRecord(selectedEntry));
    expect(children.table?.selection.selectedRecord).toBe(selectedEntry);

    act(() => pagePreferences().search!.apply('missing'));
    await waitFor(() => expect(children.table?.filters.search).toBe('missing'));
    act(() => pagePreferences().setView!('calendar'));

    await screen.findByTestId('hours-calendar');
    expect(children.calendar?.selection.selectedStaff?.id).toBe(coworker.id);
  });

  it('supplies restored filters to both views and cycle bounds to the calendar', async () => {
    renderHours();
    await waitFor(() => expect(children.calendar?.ready).toBe(true));

    expect(children.calendar?.filters).toEqual(expect.objectContaining({ cycleIds: ['cycle-1'] }));
    expect(children.calendar?.dateRange).toEqual({ start: '2026-07-01', end: '2026-09-01' });

    act(() => pagePreferences().setView!('table'));
    await screen.findByTestId('hours-table');

    expect(children.table?.filters).toEqual(expect.objectContaining({ cycleIds: ['cycle-1'] }));
  });

  // Selection and coordination.
  it('shares staff selection from calendar rows and table entries with both dashboards', async () => {
    vi.mocked(getStaffReferences).mockResolvedValue([{ ...coworker, writable: true }, staffMember]);
    renderHours();
    await waitFor(() => expect(children.calendar?.ready).toBe(true));
    expect(children.calendar?.selection.selectedStaff?.id).toBe(staffMember.id);

    act(() => children.calendar!.selection.selectStaff(coworker));
    expect(children.payPeriod?.staff?.id).toBe(coworker.id);
    expect(children.cycleSummary?.staff?.id).toBe(coworker.id);
    act(() => pagePreferences().setView!('table'));
    await screen.findByTestId('hours-table');

    act(() => children.table!.selection.selectRecord(entry));
    expect(children.payPeriod?.staff?.id).toBe(staffMember.id);
    expect(children.cycleSummary?.staff?.id).toBe(staffMember.id);
  });

  it('shows an administrator the history of the entry selected in either view', async () => {
    auth.role = 'admin';
    renderHours();
    await screen.findByTestId('hours-calendar');
    expect(screen.getByText('Select a logged entry to view history.')).toBeInTheDocument();

    act(() => children.calendar!.selection.selectRecord(entry));
    await waitFor(() => expect(getAuditEdits).toHaveBeenLastCalledWith('hours', entry.id, { signal: expect.any(AbortSignal) }));

    act(() => pagePreferences().setView!('table'));
    await screen.findByTestId('hours-table');
    expect(children.table?.selection.selectedRecord).toEqual(entry);

    act(() => children.table!.selection.selectRecord({ ...entry, id: 'entry-2' }));
    await waitFor(() => expect(getAuditEdits).toHaveBeenLastCalledWith('hours', 'entry-2', { signal: expect.any(AbortSignal) }));
  });
});

/**
 * Opens the Hours route with real page preferences.
 * @example renderHours() // opens Hours as the default staff member
 */
function renderHours() {
  return renderWithQueryClient(
    <MemoryRouter><Hours /></MemoryRouter>,
  );
}

/** Returns the latest page preferences supplied to the real PageContainer.
 * Requires the route to have rendered its container.
 * @example pagePreferences().search?.appliedValue // current domain search text
 */
function pagePreferences() {
  return vi.mocked(PageContainer).mock.lastCall![0].preferences!;
}
