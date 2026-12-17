import { renderWithQueryClient } from '../../tests/queryClientTestUtils';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import Leads from './Leads';
import type { LeadOrigin } from '../../../../backend/src/contracts/outreach/leads/lead.schemas';
import type { Lead } from './types';
import { getLeadTableData } from './components/LeadTable/api/leadTable.api';
import { getLeadNotes } from './components/LeadDashboard/LeadNotesDashboard/api/leadNotes.api';
import { deleteLead, setLead, setLeadStatus, signUpLead } from './api/leads.api';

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
  signUpLead: vi.fn(),
  setLeadStatus: vi.fn(),
}));

vi.mock('../../auth/authContext', () => ({
  useAuth: () => ({ permissions: ['read:outreach', 'write:outreach'] }),
}));
vi.mock('../../common/features/Preferences/account/api/preferences.api', () => preferenceApi);

vi.mock('../../common/features/referenceData/hooks/useReferenceData', async importOriginal => ({
  ...await importOriginal<typeof import('../../common/features/referenceData/hooks/useReferenceData')>(),
  useProgramReferences: () => ({ data: [{ id: 'program-1', title: 'Future Ready' }], isLoading: false, error: null }),
}));

vi.mock('../Programming/Programs/api/programCycleAssignments.api', () => ({
  getProgramCycleAssignments: vi.fn().mockResolvedValue([]),
}));

describe('Leads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    vi.mocked(signUpLead).mockResolvedValue({ lead: {
      ...lead, convertedYouthId: 'youth-1', status: 'signed_up',
    } });
    vi.mocked(setLeadStatus).mockReset();
    vi.mocked(setLead).mockReset();
    vi.mocked(deleteLead).mockResolvedValue({ id: 'lead-1' });
    vi.mocked(getLeadTableData).mockReset();
    vi.mocked(getLeadNotes).mockResolvedValue([]);
    vi.mocked(getLeadTableData).mockResolvedValue({ rows: [lead], nextCursor: null });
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
  it('keeps the selected dashboard synchronized with status responses', async () => {
    const updatedLead: Lead = { ...lead, status: 'contacted', contactPhoneNumber: '416-555-0199' };
    vi.mocked(setLeadStatus).mockResolvedValue(updatedLead);
    renderPage();
    fireEvent.click(await screen.findByRole('row', { name: /Avery Outreach/ }));

    fireEvent.click(screen.getByRole('button', { name: 'More actions for Avery Outreach' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mark Contacted' }));

    expect(await screen.findByText('416-555-0199')).toBeInTheDocument();
    expect(screen.queryByText('416-555-0142')).not.toBeInTheDocument();
  });

  it('preserves an open edit draft while the table refetches', async () => {
    const { queryClient } = renderPage();
    fireEvent.click(await screen.findByRole('row', { name: /Avery Outreach/ }));
    openLeadEditor();
    fireEvent.change(screen.getByLabelText('Phone Number *'), { target: { value: '416-555-0188' } });
    const readsBeforeRefresh = vi.mocked(getLeadTableData).mock.calls.length;
    vi.mocked(getLeadTableData).mockResolvedValue({ rows: [{ ...lead, contactPhoneNumber: '416-555-0199' }], nextCursor: null });

    await act(async () => queryClient.invalidateQueries({ queryKey: ['leads', 'table'] }));

    expect(screen.getByLabelText('Phone Number *')).toHaveValue('416-555-0188');
    expect(getLeadTableData).toHaveBeenCalledTimes(readsBeforeRefresh + 1);
  });

  it('keeps the selected dashboard synchronized after editing', async () => {
    vi.mocked(setLead).mockResolvedValue({ ...lead, contactPhoneNumber: '416-555-0188' });
    renderPage();
    fireEvent.click(await screen.findByRole('row', { name: /Avery Outreach/ }));
    openLeadEditor();
    fireEvent.change(screen.getByLabelText('Phone Number *'), { target: { value: '416-555-0188' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('416-555-0188')).toBeInTheDocument();
    expect(screen.queryByText('416-555-0142')).not.toBeInTheDocument();
  });

  it('keeps the selected dashboard synchronized after sign-up', async () => {
    vi.mocked(signUpLead).mockResolvedValue({ lead: {
      ...lead,
      status: 'signed_up',
      convertedYouthId: 'youth-1',
      contactPhoneNumber: '416-555-0177',
    } });
    renderPage();
    fireEvent.click(await screen.findByRole('row', { name: /Avery Outreach/ }));
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Avery Outreach' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign Up' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Program and cycle enrollment' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('416-555-0177')).toBeInTheDocument();
    expect(screen.queryByText('416-555-0142')).not.toBeInTheDocument();
  });

  it('clears a selected dashboard after deleting that lead', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('row', { name: /Avery Outreach/ }));
    expect(screen.getByText('416-555-0142')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Avery Outreach' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(deleteLead).toHaveBeenCalledWith('lead-1'));
    await waitFor(() => expect(screen.queryByText('416-555-0142')).not.toBeInTheDocument());
  });

  it('preserves the selected dashboard after deleting another lead', async () => {
    const otherLead = {
      ...lead,
      id: 'lead-2',
      youthFirstName: 'Sam',
      youthLastName: 'Stable',
      contactPhoneNumber: '416-555-0101',
    };
    vi.mocked(getLeadTableData).mockResolvedValue({ rows: [lead, otherLead], nextCursor: null });
    vi.mocked(deleteLead).mockResolvedValue({ id: 'lead-2' });
    renderPage();
    fireEvent.click(await screen.findByRole('row', { name: /Avery Outreach/ }));
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Sam Stable' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(deleteLead).toHaveBeenCalledWith('lead-2'));
    expect(screen.getByText('416-555-0142')).toBeInTheDocument();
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

/**
 * Opens the selected Avery Outreach lead through its rendered row action menu.
 * Requires the lead's row to be loaded and selected.
 * @example openLeadEditor() // opens the edit form before changing its draft
 */
function openLeadEditor() {
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Avery Outreach' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
}
