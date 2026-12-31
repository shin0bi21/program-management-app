import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeYouthProfile } from '../../../../../tests/factories/youth';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import type { YouthProfileNote } from '../../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import YouthNotesDashboard from './YouthNotesDashboard';

const api = vi.hoisted(() => ({
  deleteYouthProfileNote: vi.fn(),
  getYouthProfileNoteReferenceData: vi.fn(),
  getYouthProfileNotes: vi.fn(),
  setYouthProfileNote: vi.fn(),
}));

vi.mock('../../../api/youth.api', () => api);

const youth = makeYouthProfile();
const note: YouthProfileNote = {
  id: 'profile-note-1',
  youthId: youth.id,
  category: 'general',
  categoryLabel: 'General',
  details: 'Youth profile note',
  createdAt: '2026-07-21T23:00:00.000Z',
  createdBy: 'Admin User',
};

describe('YouthNotesDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getYouthProfileNoteReferenceData.mockResolvedValue({
      categories: [
        { id: 'general', name: 'General' },
        { id: 'health', name: 'Health' },
        { id: 'preference', name: 'Preference' },
      ],
    });
    api.getYouthProfileNotes.mockResolvedValue([note]);
    api.deleteYouthProfileNote.mockResolvedValue(undefined);
  });

  it('asks for a youth before loading notes', () => {
    render(<YouthNotesDashboard youth={null} canWrite />);

    expect(screen.getByText('Select a youth to view notes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View profile notes' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add profile note' })).toBeDisabled();
    expect(api.getYouthProfileNotes).not.toHaveBeenCalled();
  });

  it('recovers when notes fail to load', async () => {
    api.getYouthProfileNotes.mockRejectedValueOnce(new Error('Offline'));
    render(<YouthNotesDashboard youth={youth} canWrite />);
    expect(await screen.findByText('Profile notes unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.getByText('General').closest('dt')!.nextSibling).toHaveTextContent('1'));
  });

  it('shows loading, then the empty message', async () => {
    api.getYouthProfileNotes.mockResolvedValue([]);
    render(<YouthNotesDashboard youth={youth} canWrite />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading profile notes…');
    expect(await screen.findByText('No profile notes recorded.')).toBeInTheDocument();
    expect(api.getYouthProfileNotes).toHaveBeenCalledWith(youth.id, { signal: expect.any(AbortSignal) });
  });

  it('recovers when note categories fail to load', async () => {
    api.getYouthProfileNoteReferenceData.mockRejectedValueOnce(new Error('Offline'));
    render(<YouthNotesDashboard youth={youth} canWrite />);
    expect(await screen.findByText('Profile notes unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect((await screen.findByText('General')).closest('dt')!.nextSibling).toHaveTextContent('1');
    expect(api.getYouthProfileNotes).toHaveBeenCalledOnce();
  });

  it('counts notes by category, including categories without any', async () => {
    api.getYouthProfileNotes.mockResolvedValue([
      note,
      { ...note, id: 'profile-note-2' },
      { ...note, id: 'profile-note-3', category: 'health', categoryLabel: 'Health' },
    ]);
    render(<YouthNotesDashboard youth={youth} canWrite />);

    expect((await screen.findByText('General')).closest('dt')!.nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Health').closest('dt')!.nextSibling).toHaveTextContent('1');
    expect(screen.getByText('Preference').closest('dt')!.nextSibling).toHaveTextContent('0');
  });

  it('lists only the notes in the category whose label is chosen', async () => {
    api.getYouthProfileNotes.mockResolvedValue([
      note,
      { ...note, id: 'profile-note-2', category: 'health', categoryLabel: 'Health', details: 'Carries an inhaler.' },
    ]);
    render(<YouthNotesDashboard youth={youth} canWrite />);

    fireEvent.click(await screen.findByRole('button', { name: 'Health' }));

    const list = within(screen.getByRole('dialog', { name: 'Health Notes' }));
    expect(list.getByText('Carries an inhaler.')).toBeInTheDocument();
    expect(list.queryByText(note.details)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Preference' })).not.toBeInTheDocument();
  });

  it('hides note changes without write permission', async () => {
    render(<YouthNotesDashboard youth={youth} canWrite={false} />);

    const list = await openList();
    expect(within(list).getByText(note.details)).toBeInTheDocument();
    for (const name of ['Add profile note', 'Edit profile note', 'Delete profile note']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('opens a blank editor from Add', async () => {
    render(<YouthNotesDashboard youth={youth} canWrite />);

    await screen.findByText('General');
    fireEvent.click(screen.getByRole('button', { name: 'Add profile note' }));

    expect(screen.getByRole('dialog', { name: 'Add Profile Note' })).toBeInTheDocument();
  });

  it('opens the saved note from Edit', async () => {
    render(<YouthNotesDashboard youth={youth} canWrite />);

    await openList();
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile note' }));

    const editor = screen.getByRole('dialog', { name: 'Edit Profile Note' });
    expect(within(editor).getByDisplayValue(note.details)).toBeInTheDocument();
  });

  it('confirms deletion and removes the note from its category list and the dashboard', async () => {
    render(<YouthNotesDashboard youth={youth} canWrite />);

    fireEvent.click(await screen.findByRole('button', { name: 'General' }));
    api.getYouthProfileNotes.mockResolvedValue([]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete profile note' }));
    const deleteModal = screen.getByRole('dialog', { name: 'Delete Profile Note' });
    fireEvent.click(within(deleteModal).getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByText('No general notes recorded.')).toBeInTheDocument();
    const dashboard = screen.getByRole('article', { name: 'Profile Notes' });
    expect(await within(dashboard).findByText('No profile notes recorded.')).toBeInTheDocument();
    expect(api.deleteYouthProfileNote).toHaveBeenCalledWith(youth.id, note.id);
  });
});

/** Opens the full list once its records load. @example await openList() // the list's dialog */
async function openList() {
  const view = screen.getByRole('button', { name: 'View profile notes' });
  await waitFor(() => expect(view).toBeEnabled());
  fireEvent.click(view);
  return screen.getByRole('dialog', { name: 'Profile Notes' });
}
