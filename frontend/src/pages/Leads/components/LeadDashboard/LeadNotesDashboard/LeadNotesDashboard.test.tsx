import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import type { Lead } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import LeadNotesDashboard from './LeadNotesDashboard';

const api = vi.hoisted(() => ({
  getLeadNotes: vi.fn(),
  setLeadNote: vi.fn(),
  deleteLeadNote: vi.fn(),
}));

vi.mock('./api/leadNotes.api', () => api);

const LEADS_QUERY_KEY = ['leads'] as const;

const lead: Lead = {
  id: 'lead-1',
  origin: 'external',
  submittedByRole: 'guardian',
  convertedYouthId: null,
  youthFirstName: 'Avery',
  youthLastName: 'Outreach',
  age: 14, dateOfBirth: `${new Date().getFullYear() - 14}-01-01`,
  school: 'Test School',
  recommendedProgramId: null,
  recommendedProgram: null,
  contactPhoneNumber: '519-555-0100',
  contactRelationship: 'guardian',
  discoverySource: 'online',
  notes: null,
  status: 'new',
  statusUpdatedAt: '2026-08-07T12:00:00.000Z',
  createdAt: '2026-08-07T12:00:00.000Z',
};

const existingNote = {
  id: 'note-1',
  leadId: lead.id,
  category: 'follow_up' as const,
  details: 'Called and left a message.',
  createdAt: '2026-08-07T13:00:00.000Z',
  createdBy: 'Quinton Macnevin',
};

describe('LeadNotesDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getLeadNotes.mockResolvedValue([existingNote]);
    api.setLeadNote.mockResolvedValue({ ...existingNote, details: 'Reached guardian.' });
  });

  it('removes previous note actions while another lead loads', async () => {
    let resolveNotes!: (notes: typeof existingNote[]) => void;
    const pendingNotes = new Promise<typeof existingNote[]>(resolve => { resolveNotes = resolve; });
    api.getLeadNotes.mockResolvedValueOnce([existingNote]).mockReturnValueOnce(pendingNotes);
    const { rerender } = render(<LeadNotesDashboard queryKey={LEADS_QUERY_KEY} lead={lead} canWrite />);
    await screen.findByText('Notes (1)');

    rerender(<LeadNotesDashboard queryKey={LEADS_QUERY_KEY} lead={{ ...lead, id: 'lead-2' }} canWrite />);

    expect(screen.getByRole('status', { name: 'Loading follow-up notes…' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View follow-up note' })).not.toBeInTheDocument();
    expect(screen.queryByText('No follow-up notes recorded.')).not.toBeInTheDocument();

    await act(async () => { resolveNotes([]); });
    expect(await screen.findByText('No follow-up notes recorded.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps cached notes visible during a same-lead background refresh', async () => {
    api.getLeadNotes.mockResolvedValueOnce([existingNote]).mockReturnValueOnce(new Promise(() => {}));
    const { queryClient } = render(<LeadNotesDashboard queryKey={LEADS_QUERY_KEY} lead={lead} canWrite />);
    await screen.findByText('Notes (1)');

    act(() => { void queryClient.invalidateQueries({ queryKey: ['leads', lead.id, 'notes'] }); });

    await waitFor(() => expect(api.getLeadNotes).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: 'View follow-up note' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('opens the selected note with its saved text and author', async () => {
    render(<LeadNotesDashboard queryKey={LEADS_QUERY_KEY} lead={lead} canWrite />);

    expect(await screen.findByText('Follow-up')).toBeInTheDocument();
    expect(screen.queryByText(existingNote.details)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View follow-up note' }));
    expect(screen.getByRole('heading', { name: 'Follow-up Note' })).toBeInTheDocument();
    expect(screen.getByText(existingNote.details)).toBeInTheDocument();
    expect(screen.getByText(existingNote.createdBy)).toBeInTheDocument();
  });

  it('adds a follow-up note for a signed-up lead', async () => {
    api.setLeadNote.mockResolvedValue({ ...existingNote, id: 'note-2', details: 'Confirmed attendance.' });
    render(<LeadNotesDashboard queryKey={LEADS_QUERY_KEY} lead={{ ...lead, status: 'signed_up' }} canWrite />);

    await screen.findByText('Follow-up');
    fireEvent.click(screen.getByRole('button', { name: 'Add follow-up note' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Note *' }), { target: { value: 'Confirmed attendance.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Notes (2)')).toBeInTheDocument();
    expect(api.setLeadNote).toHaveBeenCalledExactlyOnceWith(lead.id, 'Confirmed attendance.', undefined);
  });

  it('edits note details without offering category changes', async () => {
    const { queryClient } = render(<LeadNotesDashboard queryKey={LEADS_QUERY_KEY} lead={lead} canWrite />);

    await screen.findByText('Follow-up');
    expect(screen.getByRole('button', { name: 'Delete follow-up note' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit follow-up note' }));
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note *' }), { target: { value: ' Reached guardian. ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(queryClient.getQueryData([...LEADS_QUERY_KEY, lead.id, 'notes']))
      .toEqual([{ ...existingNote, details: 'Reached guardian.' }]));
    expect(api.setLeadNote).toHaveBeenCalledExactlyOnceWith(lead.id, 'Reached guardian.', existingNote.id);
  });

  it('confirms deletion and removes the note from the dashboard count', async () => {
    api.deleteLeadNote.mockResolvedValue(undefined);
    render(<LeadNotesDashboard queryKey={LEADS_QUERY_KEY} lead={lead} canWrite />);

    await screen.findByText('Notes (1)');
    fireEvent.click(screen.getByRole('button', { name: 'Delete follow-up note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(api.deleteLeadNote).toHaveBeenCalledWith(lead.id, existingNote.id));
    expect(await screen.findByText('Notes (0)')).toBeInTheDocument();
  });

  it('recovers when notes fail to load', async () => {
    api.getLeadNotes.mockRejectedValueOnce(new Error('Offline'));
    render(<LeadNotesDashboard queryKey={LEADS_QUERY_KEY} lead={lead} canWrite />);
    expect(await screen.findByText('Follow-up notes unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('button', { name: 'View follow-up note' })).toBeInTheDocument();
  });
});
