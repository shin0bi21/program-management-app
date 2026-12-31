import { fireEvent, screen, within } from '@testing-library/react';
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
    api.getYouthProfileNoteReferenceData.mockResolvedValue({ categories: [{ id: 'general', name: 'General' }] });
    api.getYouthProfileNotes.mockResolvedValue([note]);
    api.deleteYouthProfileNote.mockResolvedValue(undefined);
  });

  it('asks for a youth before loading notes', () => {
    render(<YouthNotesDashboard youth={null} canWrite />);

    expect(screen.getByText('Select a youth to view notes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add profile note' })).toBeDisabled();
    expect(api.getYouthProfileNotes).not.toHaveBeenCalled();
  });

  it('recovers when notes fail to load', async () => {
    api.getYouthProfileNotes.mockRejectedValueOnce(new Error('Offline'));
    render(<YouthNotesDashboard youth={youth} canWrite />);
    expect(await screen.findByText('Profile notes unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('button', { name: 'View profile note' })).toBeInTheDocument();
  });

  it('shows loading, then the empty message', async () => {
    api.getYouthProfileNotes.mockResolvedValue([]);
    render(<YouthNotesDashboard youth={youth} canWrite />);

    expect(screen.getByRole('status', { name: 'Loading profile notes…' })).toBeInTheDocument();
    expect(await screen.findByText('No profile notes recorded.')).toBeInTheDocument();
    expect(api.getYouthProfileNotes).toHaveBeenCalledWith(youth.id, { signal: expect.any(AbortSignal) });
  });

  it('keeps note details out of the dashboard until the note is opened', async () => {
    render(<YouthNotesDashboard youth={youth} canWrite />);

    const viewNote = await screen.findByRole('button', { name: 'View profile note' });
    expect(screen.queryByText(note.details)).not.toBeInTheDocument();
    fireEvent.click(viewNote);

    expect(screen.getByText(note.details)).toBeInTheDocument();
  });

  it('hides note changes without write permission', async () => {
    render(<YouthNotesDashboard youth={youth} canWrite={false} />);

    expect(await screen.findByRole('button', { name: 'View profile note' })).toBeInTheDocument();
    for (const name of ['Add profile note', 'Edit profile note', 'Delete profile note']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('opens a blank editor from Add', async () => {
    render(<YouthNotesDashboard youth={youth} canWrite />);

    await screen.findByRole('button', { name: 'View profile note' });
    fireEvent.click(screen.getByRole('button', { name: 'Add profile note' }));

    expect(screen.getByRole('dialog', { name: 'Add Profile Note' })).toBeInTheDocument();
  });

  it('opens the saved note from Edit', async () => {
    render(<YouthNotesDashboard youth={youth} canWrite />);

    fireEvent.click(await screen.findByRole('button', { name: 'Edit profile note' }));

    const editor = screen.getByRole('dialog', { name: 'Edit Profile Note' });
    expect(within(editor).getByDisplayValue(note.details)).toBeInTheDocument();
  });

  it('confirms deletion and removes the note from the list', async () => {
    api.getYouthProfileNotes.mockResolvedValueOnce([note]).mockResolvedValue([]);
    render(<YouthNotesDashboard youth={youth} canWrite />);

    fireEvent.click(await screen.findByRole('button', { name: 'Delete profile note' }));
    const deleteModal = screen.getByRole('dialog', { name: 'Delete Profile Note' });
    fireEvent.click(within(deleteModal).getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByText('No profile notes recorded.')).toBeInTheDocument();
    expect(api.deleteYouthProfileNote).toHaveBeenCalledWith(youth.id, note.id);
  });
});
