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

  it('owns empty, unselected, and add-note states', async () => {
    const view = renderWithQueryClient(
      <SessionNotesDashboard queryKey={queryKey} session={null} canWrite />,
    );
    expect(screen.getByText('No session selected.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add notes' })).toBeDisabled();
    expect(api.getSessionNotes).not.toHaveBeenCalled();

    view.unmount();
    renderWithQueryClient(
      <SessionNotesDashboard queryKey={queryKey} session={session} canWrite />,
    );
    expect(screen.getByRole('status', { name: 'Loading notes…' })).toBeInTheDocument();
    expect(await screen.findByText('No notes.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add notes' }));
    expect(screen.getByRole('heading', { name: 'Add Note' })).toBeInTheDocument();
  });

  it('shows note metadata and linked-youth details', async () => {
    api.getSessionNotes.mockResolvedValue([note]);
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);

    expect(await screen.findByRole('button', { name: 'View session note' })).toBeInTheDocument();
    expect(screen.queryByText(note.details)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View session note' }));
    expect(screen.getByRole('heading', { name: 'Session Note' })).toBeInTheDocument();
    expect(screen.getByText(note.details)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Session note navigation' })).not.toBeInTheDocument();
  });

  it('navigates between multiple note details and disables arrows at the ends', async () => {
    const notes = [
      { ...note, id: 'note-1', details: 'First note.' },
      { ...note, id: 'note-2', details: 'Second note.' },
      { ...note, id: 'note-3', details: 'Third note.' },
    ];
    api.getSessionNotes.mockResolvedValue(notes);
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);

    const viewButtons = await screen.findAllByRole('button', { name: 'View session note' });
    fireEvent.click(viewButtons[1]);

    const previous = screen.getByRole('button', { name: 'Previous session note' });
    const next = screen.getByRole('button', { name: 'Next session note' });
    expect(screen.getByText('Second note.')).toBeInTheDocument();
    expect(previous).toBeEnabled();
    expect(next).toBeEnabled();

    fireEvent.click(next);
    expect(screen.getByText('Third note.')).toBeInTheDocument();
    expect(next).toBeDisabled();

    fireEvent.click(previous);
    fireEvent.click(previous);
    expect(screen.getByText('First note.')).toBeInTheDocument();
    expect(previous).toBeDisabled();
  });

  it('opens editing and deletes through the dashboard-owned confirmation flow', async () => {
    api.getSessionNotes.mockResolvedValueOnce([note]).mockResolvedValue([]);
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);

    await screen.findByRole('button', { name: 'Edit session note' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit session note' }));
    expect(screen.getByRole('heading', { name: 'Edit Note' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: 'Delete session note' }));
    const deleteModal = screen.getByRole('dialog', { name: 'Delete Note' });
    fireEvent.click(within(deleteModal).getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(api.deleteSessionNote).toHaveBeenCalledWith(session.id, note.id));
    expect(await screen.findByText('No notes.')).toBeInTheDocument();
  });

  it('recovers when notes fail to load', async () => {
    api.getSessionNotes.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue([note]);
    renderWithQueryClient(<SessionNotesDashboard queryKey={queryKey} session={session} canWrite />);
    expect(await screen.findByText('Session notes unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('button', { name: 'View session note' })).toBeInTheDocument();
  });
});
