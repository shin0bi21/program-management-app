import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SessionNote } from '../../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import { makeProgramSession } from '../../../../../../tests/factories/session';
import { renderWithQueryClient } from '../../../../../../tests/queryClientTestUtils';
import SessionNotesDashboard from './SessionNotesDashboard';

const queryKey = ['sessions'] as const;
const api = vi.hoisted(() => ({
  deleteSessionNote: vi.fn(),
  getSessionNoteReferenceData: vi.fn(),
  getSessionNotes: vi.fn(),
  getSessionRoster: vi.fn(),
  setSessionNote: vi.fn(),
}));

vi.mock('../../../api/sessions.api', () => api);

const session = makeProgramSession();

const note = {
  id: 'note-1',
  sessionId: session.id,
  category: 'achievement',
  categoryLabel: 'Achievement',
  details: 'Maya led the opening activity.',
  createdAt: '2026-07-28T23:30:00.000Z',
  createdBy: 'Programming Demo',
  youth: [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson' }],
} satisfies SessionNote;

describe('SessionNotesDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getSessionNoteReferenceData.mockResolvedValue({
      categories: [
        { id: 'general', name: 'General' },
        { id: 'attendance', name: 'Attendance' },
        { id: 'behaviour', name: 'Behaviour' },
        { id: 'achievement', name: 'Achievement' },
      ],
    });
    api.getSessionNotes.mockResolvedValue([]);
    api.getSessionRoster.mockResolvedValue([]);
    api.deleteSessionNote.mockResolvedValue({});
  });

  it('asks for a session before loading notes', () => {
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={null} canWrite />);

    expect(screen.getByText('Select a session to view notes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View notes' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add notes' })).toBeDisabled();
    expect(api.getSessionNotes).not.toHaveBeenCalled();
  });

  it('recovers when notes fail to load', async () => {
    api.getSessionNotes.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue([note]);
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);
    expect(await screen.findByText('Session notes unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.getByText('Notes').nextSibling).toHaveTextContent('1'));
  });

  it('shows loading, then the empty message', async () => {
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading notes…');
    expect(await screen.findByText('No notes.')).toBeInTheDocument();
  });

  it('lists notes in full with their linked youth', async () => {
    api.getSessionNotes.mockResolvedValue([note, { ...note, id: 'note-2', details: 'No youth linked.', youth: [] }]);
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);

    const list = within(await openList());

    expect(list.getByText(note.details)).toBeInTheDocument();
    expect(list.getByText('No youth linked.')).toBeInTheDocument();
    expect(list.getAllByText('Linked youth: Maya Thompson')).toHaveLength(1);
  });

  it('hides note changes without write permission', async () => {
    api.getSessionNotes.mockResolvedValue([note]);
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite={false} />);

    const list = await openList();
    expect(within(list).getByText(note.details)).toBeInTheDocument();
    for (const name of ['Add notes', 'Edit session note', 'Delete session note']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('opens a blank editor from Add', async () => {
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);

    await screen.findByText('No notes.');
    fireEvent.click(screen.getByRole('button', { name: 'Add notes' }));

    expect(screen.getByRole('heading', { name: 'Add Note' })).toBeInTheDocument();
  });

  it('opens the saved note from Edit', async () => {
    api.getSessionNotes.mockResolvedValue([note]);
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);

    await openList();
    fireEvent.click(screen.getByRole('button', { name: 'Edit session note' }));

    expect(screen.getByRole('heading', { name: 'Edit Note' })).toBeInTheDocument();
    expect(screen.getByDisplayValue(note.details)).toBeInTheDocument();
  });

  it('confirms deletion and removes the note from the dashboard', async () => {
    api.getSessionNotes.mockResolvedValue([note]);
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);

    await openList();
    api.getSessionNotes.mockResolvedValue([]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete session note' }));
    const deleteModal = screen.getByRole('dialog', { name: 'Delete Note' });
    fireEvent.click(within(deleteModal).getByRole('button', { name: 'Confirm' }));

    const dashboard = screen.getByRole('article', { name: 'Notes' });
    expect(await within(dashboard).findByText('No notes.')).toBeInTheDocument();
    expect(api.deleteSessionNote).toHaveBeenCalledWith(session.id, note.id);
  });
});

/** Opens the full list once its records load. @example await openList() // the list's dialog */
async function openList() {
  const view = screen.getByRole('button', { name: 'View notes' });
  await waitFor(() => expect(view).toBeEnabled());
  fireEvent.click(view);
  return screen.getByRole('dialog', { name: 'Session Notes' });
}
