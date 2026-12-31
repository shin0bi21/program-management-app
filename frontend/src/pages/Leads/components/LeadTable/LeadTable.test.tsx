import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeLead } from '../../../../tests/factories/lead';
import { renderWithQueryClient } from '../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../tests/tableTestUtils';
import type { LeadFilters } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import { deleteLead, setLeadStatus } from '../../api/leads.api';
import type { LeadModalProps } from '../LeadModal/LeadModal';
import type { SignUpLeadModalProps } from '../SignUpLeadModal/SignUpLeadModal';
import { getLeadTableData } from './api/leadTable.api';
import LeadTable from './LeadTable';

const modals = vi.hoisted(() => ({
  lead: null as LeadModalProps | null,
  signUp: null as SignUpLeadModalProps | null,
}));

// The forms and their saves belong to each modal's own tests.
vi.mock('../LeadModal/LeadModal', () => ({
  default: (props: LeadModalProps) => {
    modals.lead = props;
    return null;
  },
}));
vi.mock('../SignUpLeadModal/SignUpLeadModal', () => ({
  default: (props: SignUpLeadModalProps) => {
    modals.signUp = props;
    return null;
  },
}));
vi.mock('./api/leadTable.api', () => ({ getLeadTableData: vi.fn() }));
vi.mock('../../api/leads.api', () => ({ deleteLead: vi.fn(), setLeadStatus: vi.fn() }));

const lead = makeLead();
const filters: LeadFilters = {
  search: 'Avery', statuses: ['new'], programIds: ['program-1'], submitterRoles: ['parent'],
};
const tableProps = {
  queryKey: ['leads'],
  filters,
  preferences: makeTablePreferences('created', true),
  canWrite: true,
  selection: {
    selectedLeadId: lead.id, selectLead: vi.fn(), updateSelectedLead: vi.fn(), removeSelectedLead: vi.fn(),
  },
};

describe('LeadTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(modals, { lead: null, signUp: null });
    vi.mocked(getLeadTableData).mockResolvedValue({ rows: [lead], nextCursor: null });
  });

  it('waits for restored preferences, then requests leads with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<LeadTable {...tableProps} ready={false} />);
    expect(getLeadTableData).not.toHaveBeenCalled();

    rerender(<LeadTable {...tableProps} />);

    expect(await screen.findByRole('row', { name: /Avery Outreach/ })).toBeInTheDocument();
    expect(getLeadTableData).toHaveBeenCalledExactlyOnceWith(
      { ...filters, sort: 'created', direction: 'desc' },
      { signal: expect.any(AbortSignal) },
    );
  });

  it('marks the selected lead and selects the clicked row', async () => {
    renderWithQueryClient(<LeadTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Avery Outreach/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectLead).toHaveBeenCalledExactlyOnceWith(lead);
  });

  it('offers no row actions to read-only users', async () => {
    renderWithQueryClient(<LeadTable {...tableProps} canWrite={false} />);

    await screen.findByRole('row', { name: /Avery Outreach/ });
    expect(screen.queryByRole('button', { name: 'More actions for Avery Outreach' })).not.toBeInTheDocument();
  });

  it('updates the row and selected lead after an edit without reloading the table', async () => {
    const saved = { ...lead, school: 'Updated High' };
    await renderLoadedTable();

    chooseAction('Edit');
    expect(modals.lead!.lead).toEqual(lead);
    act(() => modals.lead!.onSaved(saved));

    expect(await screen.findByRole('row', { name: /Updated High/ })).toBeInTheDocument();
    expect(tableProps.selection.updateSelectedLead).toHaveBeenCalledExactlyOnceWith(saved);
    expect(getLeadTableData).toHaveBeenCalledOnce();
  });

  it('updates the row and selected lead after a sign-up', async () => {
    const saved = makeLead({ status: 'signed_up', convertedYouthId: 'youth-1' });
    await renderLoadedTable();

    chooseAction('Sign Up');
    expect(modals.signUp!.lead).toEqual(lead);
    act(() => modals.signUp!.onSaved(saved));

    expect(await screen.findByRole('row', { name: /Signed Up/i })).toBeInTheDocument();
    expect(tableProps.selection.updateSelectedLead).toHaveBeenCalledExactlyOnceWith(saved);
  });

  it('updates the row and selected lead after a status change', async () => {
    const saved = makeLead({ status: 'contacted' });
    vi.mocked(setLeadStatus).mockResolvedValue(saved);
    await renderLoadedTable();

    chooseAction('Mark Contacted');

    expect(await screen.findByRole('row', { name: /Contacted/ })).toBeInTheDocument();
    expect(setLeadStatus).toHaveBeenCalledExactlyOnceWith(lead.id, 'contacted');
    expect(tableProps.selection.updateSelectedLead).toHaveBeenCalledExactlyOnceWith(saved);
  });

  it('shows why a status change failed and keeps the row', async () => {
    vi.mocked(setLeadStatus).mockRejectedValue(new Error('offline'));
    await renderLoadedTable();

    chooseAction('Mark Contacted');

    expect(await screen.findByRole('alert')).toHaveTextContent('offline');
    expect(screen.queryByRole('row', { name: /Contacted/ })).not.toBeInTheDocument();
    expect(tableProps.selection.updateSelectedLead).not.toHaveBeenCalled();
  });

  it('removes the row and clears the selected lead after a confirmed delete', async () => {
    vi.mocked(deleteLead).mockResolvedValue(undefined);
    await renderLoadedTable();

    chooseAction('Delete');
    expect(deleteLead).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(screen.queryByRole('row', { name: /Avery Outreach/ })).not.toBeInTheDocument());
    expect(deleteLead).toHaveBeenCalledExactlyOnceWith(lead.id);
    expect(tableProps.selection.removeSelectedLead).toHaveBeenCalledExactlyOnceWith(lead.id);
  });

  it('keeps the row when a delete fails', async () => {
    vi.mocked(deleteLead).mockRejectedValue(new Error('offline'));
    await renderLoadedTable();

    chooseAction('Delete');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Avery Outreach/ })).toBeInTheDocument();
    expect(tableProps.selection.removeSelectedLead).not.toHaveBeenCalled();
  });
});

/** Shows the loaded lead to a writer. */
async function renderLoadedTable() {
  renderWithQueryClient(<LeadTable {...tableProps} />);
  await screen.findByRole('row', { name: /Avery Outreach/ });
}

/** Opens the lead's row menu and clicks one of its actions. @example chooseAction('Edit') */
function chooseAction(label: string) {
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Avery Outreach' }));
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}
