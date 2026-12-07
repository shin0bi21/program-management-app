import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProgramSession } from '../../../../../../tests/factories/session';
import { renderWithQueryClient as render } from '../../../../../../tests/queryClientTestUtils';
import SessionNoteModal from './SessionNoteModal';

const api = vi.hoisted(() => ({
  getSessionRoster: vi.fn(),
}));

vi.mock('../../../api/sessions.api', () => api);

const session = makeProgramSession({
  sessionType: 'Regular',
  date: '2026-07-28', startTime: '17:00',
  endTime: '19:30',
  description: 'Planned communication exercise',
});

describe('SessionNoteModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getSessionRoster.mockResolvedValue([
      { youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson', status: null, notes: null },
      { youthId: 'youth-2', firstName: 'Noah', lastName: 'Williams', status: null, notes: null },
    ]);
  });

  it('wires category, note text, linked youth, and pending submission state into the note form', async () => {
    let resolve!: () => void;
    const onSave = vi.fn<ComponentProps<typeof SessionNoteModal>['onSave']>(() => new Promise<void>(done => { resolve = done; }));
    render(<SessionNoteModal session={session} onClose={vi.fn()} onSave={onSave} />);

    expect(await screen.findByRole('group', { name: 'Link youth' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Category' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Behaviour' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Note *' }), { target: { value: 'Led discussion.' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Maya Thompson' }));
    expect(screen.getByRole('button', { name: 'Category' })).toHaveTextContent('Behaviour');
    expect(screen.getByRole('checkbox', { name: 'Maya Thompson' })).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith({
      category: 'behaviour',
      details: 'Led discussion.',
      youthIds: ['youth-1'],
    }));
    expect(screen.getByRole('checkbox', { name: 'Maya Thompson' })).toBeDisabled();

    await act(async () => resolve());
  });

  it('keeps submission enabled while the optional roster loads', () => {
    api.getSessionRoster.mockReturnValue(new Promise(() => {}));
    render(<SessionNoteModal session={session} onClose={vi.fn()} onSave={vi.fn().mockResolvedValue(undefined)} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(screen.getByText('Loading youth…')).toBeInTheDocument();
  });
});
