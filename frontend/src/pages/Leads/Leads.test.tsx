import { renderWithQueryClient } from '../../tests/queryClientTestUtils';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import { getProgramReferences } from '../../common/features/referenceData/api/referenceData.api';
import Leads from './Leads';
import type { LeadOrigin, Lead } from '../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import { getLeadTableData } from './components/LeadTable/api/leadTable.api';
import { getLeadNotes } from './components/LeadDashboard/LeadNotesDashboard/api/leadNotes.api';
import { deleteLead, setLead } from './api/leads.api';

// Retain the real shared container while observing its public domain preferences.
vi.mock('../../common/components/PageContainer/PageContainer', async importOriginal => {
  const original = await importOriginal<typeof import('../../common/components/PageContainer/PageContainer')>();
  return { default: vi.fn(original.default) };
});

const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
let lead: Lead;

vi.mock('./components/LeadTable/api/leadTable.api', () => ({
  getLeadTableData: vi.fn(),
}));
vi.mock('./components/LeadDashboard/LeadNotesDashboard/api/leadNotes.api', () => ({
  getLeadNotes: vi.fn(),
  setLeadNote: vi.fn(),
  deleteLeadNote: vi.fn(),
}));
vi.mock('./api/leads.api', () => ({
  setLead: vi.fn(),
  deleteLead: vi.fn(),
}));

const auth = vi.hoisted(() => ({ permissions: [] as string[] }));
vi.mock('../../auth/session', () => ({ useAuth: () => auth }));
vi.mock('../../common/features/Preferences/account/api/preferences.api', () => preferenceApi);

vi.mock('../../common/features/referenceData/api/referenceData.api', () => ({ getProgramReferences: vi.fn() }));

describe('Leads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.permissions = ['read:outreach', 'write:outreach'];
    lead = {
      id: 'lead-1', origin: 'external', submittedByRole: 'parent', convertedYouthId: null,
      youthFirstName: 'Avery', youthLastName: 'Outreach', age: 14,
      dateOfBirth: `${new Date().getFullYear() - 14}-01-01`, school: 'Outreach Test School',
      recommendedProgramId: 'program-1', recommendedProgram: 'Future Ready',
      contactPhoneNumber: '416-555-0142', contactRelationship: 'guardian',
      discoverySource: 'community_outreach', notes: null, status: 'new',
      statusUpdatedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
    };
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation((_key, value) => Promise.resolve(value));
    vi.mocked(setLead).mockReset();
    vi.mocked(deleteLead).mockResolvedValue(undefined);
    vi.mocked(getProgramReferences).mockResolvedValue([{ id: 'program-1', title: 'Future Ready' }]);
    vi.mocked(getLeadTableData).mockReset();
    vi.mocked(getLeadNotes).mockResolvedValue([]);
    vi.mocked(getLeadTableData).mockResolvedValue({ rows: [lead], nextCursor: null });
  });

  // Entry and readiness.
  it('hides write controls for read-only users', async () => {
    auth.permissions = ['read:outreach'];
    renderPage('internal');

    await screen.findByRole('row', { name: /Avery Outreach/ });
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions for Avery Outreach' })).not.toBeInTheDocument();
  });

  it('keeps leads available when programs fail to load', async () => {
    vi.mocked(getProgramReferences).mockRejectedValue(new Error('Programs unavailable'));
    renderPage();

    expect(await screen.findByRole('row', { name: /Avery Outreach/ })).toBeInTheDocument();
    expect(await screen.findByText('Programs unavailable')).toBeInTheDocument();
  });

  // Controls and views.
  it('queries internal leads with the internal origin', async () => {
    const internalLead: Lead = {
      ...lead,
      origin: 'internal',
      submittedByRole: 'staff',
    };
    vi.mocked(getLeadTableData).mockResolvedValueOnce({ rows: [internalLead], nextCursor: null });
    renderPage('internal');

    await screen.findByRole('row', { name: /Avery Outreach/ });
    expect(getLeadTableData).toHaveBeenLastCalledWith(
      expect.objectContaining({ origins: ['internal'] }),
      { signal: expect.any(AbortSignal) },
      expect.any(Object),
    );
  });

  it('filters external leads by who filled out the form', async () => {
    renderPage();
    await screen.findByRole('row', { name: /Avery Outreach/ });

    act(() => pagePreferences().filters!.apply({ submitterRoles: ['parent'] }));

    await waitFor(() => expect(getLeadTableData).toHaveBeenLastCalledWith(
      expect.objectContaining({ origins: ['external'], submitterRoles: ['parent'] }),
      { signal: expect.any(AbortSignal) },
      expect.any(Object),
    ));
  });

  // Selection and coordination.
  it('shows the selected lead contact', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('row', { name: /Avery Outreach/ }));

    expect(screen.getByText('416-555-0142')).toBeInTheDocument();
  });

  // Commands and dialogs.
  it('shows the saved contact in the selected dashboard', async () => {
    vi.mocked(setLead).mockResolvedValue({ ...lead, contactPhoneNumber: '416-555-0188' });
    renderPage();
    fireEvent.click(await screen.findByRole('row', { name: /Avery Outreach/ }));
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Avery Outreach' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Phone Number *'), { target: { value: '416-555-0188' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('416-555-0188')).toBeInTheDocument();
    expect(screen.queryByText('416-555-0142')).not.toBeInTheDocument();
  });

  it('removes the row and clears the selected dashboard after deleting that lead', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('row', { name: /Avery Outreach/ }));
    expect(screen.getByText('416-555-0142')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Avery Outreach' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(screen.queryByRole('row', { name: /Avery Outreach/ })).not.toBeInTheDocument());
    expect(screen.queryByText('416-555-0142')).not.toBeInTheDocument();
  });
});

/**
 * Renders the requested outreach collection with an isolated query cache.
 * @param origin - Internal or external leads collection to exercise.
 * @example renderPage('internal')
 */
function renderPage(origin: LeadOrigin = 'external') {
  return renderWithQueryClient(<Leads origin={origin} />);
}

/** Returns domain preferences supplied by the route to the real shared container.
 * Requires the route to have rendered its container.
 * @example pagePreferences().filters?.values // current applied lead selections
 */
function pagePreferences() {
  return vi.mocked(PageContainer).mock.lastCall![0].preferences!;
}
