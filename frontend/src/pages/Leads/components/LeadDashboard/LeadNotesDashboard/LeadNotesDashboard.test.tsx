import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeLead } from '../../../../../tests/factories/lead';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import LeadNotesDashboard from './LeadNotesDashboard';

const api = vi.hoisted(() => ({
  getLeadNotes: vi.fn(),
  setLeadNote: vi.fn(),
  deleteLeadNote: vi.fn(),
}));

vi.mock('./api/leadNotes.api', () => api);

const lead = makeLead();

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

  it('asks for a lead before loading notes', () => {
    render(<LeadNotesDashboard lead={null} canWrite />);

    expect(screen.getByText('Select a lead to view follow-up notes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View follow-up notes' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add follow-up note' })).toBeDisabled();
    expect(api.getLeadNotes).not.toHaveBeenCalled();
  });

  it('removes the previous count while another lead loads', async () => {
    let resolveNotes!: (notes: typeof existingNote[]) => void;
    const pendingNotes = new Promise<typeof existingNote[]>(resolve => { resolveNotes = resolve; });
    api.getLeadNotes.mockResolvedValueOnce([existingNote]).mockReturnValueOnce(pendingNotes);
    const { rerender } = render(<LeadNotesDashboard lead={lead} canWrite />);
    expect((await screen.findByText('Follow-up Notes')).nextSibling).toHaveTextContent('1');

    rerender(<LeadNotesDashboard lead={{ ...lead, id: 'lead-2' }} canWrite />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading follow-up notes…');
    expect(screen.queryByText('Follow-up Notes')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View follow-up notes' })).toBeDisabled();
    expect(screen.queryByText('No follow-up notes recorded.')).not.toBeInTheDocument();

    await act(async () => { resolveNotes([]); });
    expect(await screen.findByText('No follow-up notes recorded.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('recovers when notes fail to load', async () => {
    api.getLeadNotes.mockRejectedValueOnce(new Error('Offline'));
    render(<LeadNotesDashboard lead={lead} canWrite />);
    expect(await screen.findByText('Follow-up notes unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.getByText('Follow-up Notes').nextSibling).toHaveTextContent('1'));
  });

  it('keeps the count visible during a same-lead background refresh', async () => {
    api.getLeadNotes.mockResolvedValueOnce([existingNote]).mockReturnValueOnce(new Promise(() => {}));
    const { queryClient } = render(<LeadNotesDashboard lead={lead} canWrite />);
    await screen.findByText('Follow-up Notes');

    act(() => { void queryClient.invalidateQueries({ queryKey: ['lead-notes', lead.id] }); });

    await waitFor(() => expect(api.getLeadNotes).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Follow-up Notes').nextSibling).toHaveTextContent('1');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('hides note changes without write permission', async () => {
    render(<LeadNotesDashboard lead={lead} canWrite={false} />);

    const list = await openList();
    expect(within(list).getByText(existingNote.details)).toBeInTheDocument();
    for (const name of ['Add follow-up note', 'Edit follow-up note', 'Delete follow-up note']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('adds a follow-up note for a signed-up lead', async () => {
    const addedNote = { ...existingNote, id: 'note-2', details: 'Confirmed attendance.' };
    api.getLeadNotes.mockResolvedValueOnce([existingNote]).mockResolvedValue([addedNote, existingNote]);
    api.setLeadNote.mockResolvedValue(addedNote);
    render(<LeadNotesDashboard lead={{ ...lead, status: 'signed_up' }} canWrite />);

    await screen.findByText('Follow-up Notes');
    fireEvent.click(screen.getByRole('button', { name: 'Add follow-up note' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Note *' }), { target: { value: 'Confirmed attendance.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByText('Follow-up Notes').nextSibling).toHaveTextContent('2'));
    expect(api.setLeadNote).toHaveBeenCalledExactlyOnceWith(lead.id, 'Confirmed attendance.', undefined);
  });

  it('edits note details without offering category changes', async () => {
    render(<LeadNotesDashboard lead={lead} canWrite />);

    await openList();
    fireEvent.click(screen.getByRole('button', { name: 'Edit follow-up note' }));
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note *' }), { target: { value: ' Reached guardian. ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(api.setLeadNote).toHaveBeenCalledExactlyOnceWith(lead.id, 'Reached guardian.', existingNote.id));
  });

  it('confirms deletion and removes the note from the dashboard', async () => {
    api.deleteLeadNote.mockResolvedValue(undefined);
    render(<LeadNotesDashboard lead={lead} canWrite />);

    await openList();
    api.getLeadNotes.mockResolvedValue([]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete follow-up note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(api.deleteLeadNote).toHaveBeenCalledWith(lead.id, existingNote.id));
    const dashboard = screen.getByRole('article', { name: 'Follow-up Notes' });
    expect(await within(dashboard).findByText('No follow-up notes recorded.')).toBeInTheDocument();
  });
});

/** Opens the full list once its records load. @example await openList() // the list's dialog */
async function openList() {
  const view = screen.getByRole('button', { name: 'View follow-up notes' });
  await waitFor(() => expect(view).toBeEnabled());
  fireEvent.click(view);
  return screen.getByRole('dialog', { name: 'Follow-up Notes' });
}
