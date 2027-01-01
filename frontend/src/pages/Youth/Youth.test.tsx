import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Youth from './Youth';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import { getAuditEdits } from '../../common/features/Audit/components/AuditDashboard/api/audit.api';
import { getCycleReferences, getProgramReferences, getSchoolReferences } from '../../common/features/referenceData/api/referenceData.api';
import { makeCycle } from '../../tests/factories/cycle';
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
}));
const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
const authState = vi.hoisted(() => ({
  permissions: ['read:youth_profiles', 'write:youth_profiles', 'read:programs', 'read:audit'],
}));

vi.mock('./components/YouthTable/api/youthTable.api', () => ({ getYouthTableData: vi.fn() }));
vi.mock('./api/youth.api', () => youthApi);
vi.mock('../../common/features/Audit/components/AuditDashboard/api/audit.api', () => ({ getAuditEdits: vi.fn() }));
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
    authState.permissions = ['read:youth_profiles', 'write:youth_profiles', 'read:programs', 'read:audit'];
    vi.mocked(getYouthTableData).mockReset();
    vi.mocked(getProgramReferences).mockResolvedValue([{ id: 'program-1', title: 'Soft Skills' }]);
    vi.mocked(getCycleReferences).mockResolvedValue([makeCycle()]);
    vi.mocked(getSchoolReferences).mockResolvedValue([{ id: 'school-1', name: 'Central School' }]);
    youthApi.getYouthProfileNoteReferenceData.mockResolvedValue({
      categories: [
        { id: 'general', name: 'General' },
        { id: 'health', name: 'Health' },
        { id: 'preference', name: 'Preference' },
      ],
    });
    youthApi.getYouthProfileNotes.mockResolvedValue([]);
    vi.mocked(getAuditEdits).mockResolvedValue([]);
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation((_key, value) => Promise.resolve(value));
    vi.mocked(getYouthTableData).mockResolvedValue({ rows: [makeYouthProfile()], nextCursor: null });
  });

  // Entry and readiness.
  it('hides Add without youth write permission', async () => {
    authState.permissions = ['read:youth_profiles'];

    render(<Youth />);
    await screen.findByRole('button', { name: 'Filters' });

    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
  });

  it('hides the audit history without audit permission', async () => {
    authState.permissions = ['read:youth_profiles', 'write:youth_profiles'];

    render(<Youth />);
    await screen.findByRole('button', { name: 'View profile notes' });

    expect(screen.queryByRole('article', { name: 'Audit History' })).not.toBeInTheDocument();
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
      {
        search: 'Jamie', programIds: ['program-1'], cycleIds: ['cycle-1'], schoolIds: [],
        sort: 'firstName', direction: 'asc',
      },
      { signal: expect.any(AbortSignal) },
    ));
    const filters = vi.mocked(PageContainer).mock.lastCall![0].preferences!.filters!;

    act(() => filters.apply({ schoolIds: ['school-1'] }));
    await waitFor(() => expect(getYouthTableData).toHaveBeenLastCalledWith(
      {
        search: 'Jamie', programIds: ['program-1'], cycleIds: ['cycle-1'], schoolIds: ['school-1'],
        sort: 'firstName', direction: 'asc',
      },
      { signal: expect.any(AbortSignal) },
    ));
  });

  // Selection and coordination.
  it('shows the selected youth in the notes and edit history cards', async () => {
    render(<Youth />);

    const row = await screen.findByRole('row', { name: /Jamie Test/ });
    expect(screen.getByRole('button', { name: 'Add profile note' })).toBeDisabled();
    fireEvent.click(row);

    expect(screen.getByRole('button', { name: 'Add profile note' })).toBeEnabled();
    expect(await screen.findByText('No history recorded.')).toBeInTheDocument();
    expect(getAuditEdits).toHaveBeenCalledExactlyOnceWith('youth', 'youth-1', { signal: expect.any(AbortSignal) });
  });
});
