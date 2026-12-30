import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Youth from './Youth';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import { getCycleReferences, getProgramReferences, getSchoolReferences } from '../../common/features/referenceData/api/referenceData.api';
import { makeYouthProfile } from '../../tests/factories/youth';
import { renderWithQueryClient as render } from '../../tests/queryClientTestUtils';
import { getYouthTableData } from './components/YouthTable/api/youthTable.api';

vi.mock('../../common/components/PageContainer/PageContainer', async importOriginal => {
  const original = await importOriginal<typeof import('../../common/components/PageContainer/PageContainer')>();
  return { default: vi.fn(original.default) };
});

const youthApi = vi.hoisted(() => ({
  getYouthProfileNoteReferenceData: vi.fn(),
  getYouthProfileNotes: vi.fn(),
  setYouthProfileNote: vi.fn(),
  deleteYouthProfileNote: vi.fn(),
  setYouthContacts: vi.fn(),
}));
const attendanceApi = vi.hoisted(() => ({ getAttendance: vi.fn() }));
const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
const authState = vi.hoisted(() => ({
  permissions: ['read:youth_profiles', 'write:youth_profiles', 'read:programs', 'read:attendance', 'write:attendance', 'read:sessions'],
}));

vi.mock('./components/YouthTable/api/youthTable.api', () => ({ getYouthTableData: vi.fn() }));
vi.mock('./api/youth.api', () => youthApi);
vi.mock('../../common/features/Attendance/api/attendance.api', () => attendanceApi);
vi.mock('../../common/features/Preferences/account/api/preferences.api', () => preferenceApi);

vi.mock('../../common/features/referenceData/api/referenceData.api', () => ({
  getCycleReferences: vi.fn(), getProgramReferences: vi.fn(), getSchoolReferences: vi.fn(),
}));

vi.mock('../../auth/session', () => ({
  useAuth: () => ({ permissions: authState.permissions }),
}));

describe('Youth', () => {
  beforeEach(() => {
    localStorage.clear();
    authState.permissions = ['read:youth_profiles', 'write:youth_profiles', 'read:programs', 'read:attendance', 'write:attendance', 'read:sessions'];
    vi.mocked(getYouthTableData).mockReset();
    vi.mocked(getProgramReferences).mockResolvedValue([{ id: 'program-1', title: 'Soft Skills' }]);
    vi.mocked(getCycleReferences).mockResolvedValue([{
      id: 'cycle-1', title: 'Summer 2026', startsOn: '2026-07-01', endsOn: '2026-09-01', status: 'active',
    }]);
    vi.mocked(getSchoolReferences).mockResolvedValue([{ id: 'school-1', name: 'Central School' }]);
    youthApi.getYouthProfileNoteReferenceData.mockResolvedValue({
      categories: [
        { id: 'general', name: 'General' },
        { id: 'health', name: 'Health' },
        { id: 'preference', name: 'Preference' },
      ],
    });
    youthApi.getYouthProfileNotes.mockResolvedValue([]);
    attendanceApi.getAttendance.mockResolvedValue({ groups: [] });
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation((_key, value) => Promise.resolve(value));
    vi.mocked(getYouthTableData).mockResolvedValue({ rows: [makeYouthProfile()], nextCursor: null });
  });

  // Entry and readiness.
  it('loads youth records without exposing attendance to youth-only readers', async () => {
    authState.permissions = ['read:youth_profiles'];
    render(<Youth />);

    fireEvent.click((await screen.findByText('Jamie')).closest('tr')!);
    expect(screen.queryByRole('heading', { name: 'Attendance' })).not.toBeInTheDocument();
    expect(attendanceApi.getAttendance).not.toHaveBeenCalled();
  });

  it('hides Add without youth write permission', async () => {
    authState.permissions = ['read:youth_profiles'];

    render(<Youth />);
    await screen.findByRole('button', { name: 'Filters' });

    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
  });

  it('keeps youth records available when filter options fail to load', async () => {
    vi.mocked(getProgramReferences).mockRejectedValue(new Error('Programs unavailable'));
    vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycles unavailable'));
    vi.mocked(getSchoolReferences).mockRejectedValue(new Error('Schools unavailable'));
    render(<Youth />);

    expect(await screen.findByRole('row', { name: /Jamie Test/ })).toBeInTheDocument();
    expect(await screen.findByText('Programs unavailable')).toBeInTheDocument();
    expect(await screen.findByText('Cycles unavailable')).toBeInTheDocument();
    expect(await screen.findByText('Schools unavailable')).toBeInTheDocument();
  });

  // Controls and views.
  it('requests youth with the restored filters and again when School is applied', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      search: 'Jamie',
      filters: {
        programIds: ['program-1'],
        cycleIds: ['cycle-1'],
      },
    });
    render(<Youth />);
    await waitFor(() => expect(getYouthTableData).toHaveBeenLastCalledWith(
      { search: 'Jamie', programIds: ['program-1'], cycleIds: ['cycle-1'], schoolIds: [] },
      { signal: expect.any(AbortSignal) },
      { key: 'firstName', direction: 'asc', cursor: null },
    ));
    const filters = vi.mocked(PageContainer).mock.lastCall![0].preferences!.filters!;

    act(() => filters.apply({ schoolIds: ['school-1'] }));
    await waitFor(() => expect(getYouthTableData).toHaveBeenLastCalledWith(
      { search: 'Jamie', programIds: ['program-1'], cycleIds: ['cycle-1'], schoolIds: ['school-1'] },
      { signal: expect.any(AbortSignal) },
      { key: 'firstName', direction: 'asc', cursor: null },
    ));
  });

  // Selection and coordination.
  it('shows the selected profile contact', async () => {
    vi.mocked(getYouthTableData).mockResolvedValue({ rows: [makeYouthProfile({
      contacts: [{ id: 'contact-1', phoneNumber: '416-555-0101', type: 'parent' }],
    })], nextCursor: null });
    render(<Youth />);

    const row = await screen.findByRole('row', { name: /Jamie Test/ });
    expect(screen.getByRole('button', { name: 'Manage primary contact' })).toBeDisabled();
    fireEvent.click(row);

    expect(screen.getByText('416-555-0101')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage primary contact' })).toBeEnabled();
  });

  // Commands and dialogs.
  it('opens the note editor from the row action without selecting the youth', async () => {
    render(<Youth />);

    fireEvent.click(await screen.findByRole('button', { name: 'More actions for Jamie Test' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add Note' }));

    expect(screen.getByRole('dialog', { name: 'Add Profile Note' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage primary contact' })).toBeDisabled();
  });

  it('shows the saved contact in the selected dashboard', async () => {
    youthApi.setYouthContacts.mockResolvedValue(makeYouthProfile({
      contacts: [{ id: 'contact-1', phoneNumber: '416-555-0199', type: 'parent' }],
    }));
    render(<Youth />);

    fireEvent.click(await screen.findByRole('row', { name: /Jamie Test/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Manage primary contact' }));
    fireEvent.change(screen.getByLabelText('Phone Number *'), { target: { value: '416-555-0199' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('416-555-0199')).toBeInTheDocument();
  });
});
