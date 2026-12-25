import type { ComponentProps } from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { getYouthProfileNotes } from '../../../api/youth.api';
import type { YouthProfileNote } from '../../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import YouthNotesDashboard from './YouthNotesDashboard';

vi.mock('../../../api/youth.api', () => ({ getYouthProfileNotes: vi.fn() }));

const noteActions = {
  canManageProfileNotes: false,
  onAddProfileNote: vi.fn(),
  onEditProfileNote: vi.fn(),
  onDeleteProfileNote: vi.fn(),
};

describe('YouthNotesDashboard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps note details out of the dashboard and opens the selected note through its callback', async () => {
    const note: YouthProfileNote = {
      id: 'profile-note-1', youthId: 'youth-1', category: 'general', categoryLabel: 'General',
      details: 'Youth profile note', createdAt: '2026-07-21T23:00:00.000Z',
      createdBy: 'Bilal Khan',
    };
    vi.mocked(getYouthProfileNotes).mockResolvedValue([note]);
    const onSelectProfileNote = vi.fn<ComponentProps<typeof YouthNotesDashboard>['onSelectProfileNote']>();
    renderWithQueryClient(<YouthNotesDashboard {...noteActions} youthId="youth-1" onSelectProfileNote={onSelectProfileNote} />);

    const viewNote = await screen.findByRole('button', { name: 'View profile note' });
    expect(screen.queryByText(note.details)).not.toBeInTheDocument();
    fireEvent.click(viewNote);

    expect(onSelectProfileNote).toHaveBeenCalledWith(note);
  });

  it('distinguishes loading notes from an empty selected profile', async () => {
    let finishRead!: (notes: YouthProfileNote[]) => void;
    vi.mocked(getYouthProfileNotes).mockReturnValue(new Promise(resolve => { finishRead = resolve; }));
    const onSelectProfileNote = vi.fn<ComponentProps<typeof YouthNotesDashboard>['onSelectProfileNote']>();
    const { rerender } = renderWithQueryClient(<YouthNotesDashboard {...noteActions} youthId={null} onSelectProfileNote={onSelectProfileNote} />);
    expect(getYouthProfileNotes).not.toHaveBeenCalled();

    rerender(<YouthNotesDashboard {...noteActions} youthId="youth-1" onSelectProfileNote={onSelectProfileNote} />);

    expect(screen.getByRole('status', { name: 'Loading profile notes…' })).toBeInTheDocument();
    expect(screen.queryByText('No profile notes recorded.')).not.toBeInTheDocument();
    expect(getYouthProfileNotes).toHaveBeenCalledWith('youth-1', { signal: expect.any(AbortSignal) });

    await act(async () => finishRead([]));

    expect(await screen.findByText('No profile notes recorded.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('retries notes for the selected profile after its query fails', async () => {
    vi.mocked(getYouthProfileNotes)
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce([]);
    renderWithQueryClient(<YouthNotesDashboard
      {...noteActions}
      youthId="youth-1"
      onSelectProfileNote={vi.fn()}
    />);

    expect(await screen.findByText('Profile notes unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('No profile notes recorded.')).toBeInTheDocument();
    expect(getYouthProfileNotes).toHaveBeenLastCalledWith('youth-1', { signal: expect.any(AbortSignal) });
  });
});
