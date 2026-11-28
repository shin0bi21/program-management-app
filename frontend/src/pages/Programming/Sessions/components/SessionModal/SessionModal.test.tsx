import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../tests/factories/session';
import SessionModal, { type SessionModalProps } from './SessionModal';

const session = makeProgramSession({
  date: '2026-12-21', startTime: '17:00', endTime: '19:30', description: 'Practice session',
});
const sessionTypes: SessionModalProps['sessionTypes'] = [
  { id: 'Regular', name: 'Regular' },
  { id: 'Guest Speaker', name: 'Guest Speaker' },
];

describe('SessionModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('disables Save without a selected program when adding a session', async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<SessionModal target={{ mode: 'add', context: {} }} programs={[]} sessionTypes={sessionTypes} onClose={vi.fn()} onSave={vi.fn()} onSaved={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Type' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Regular' }));

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('submits edits with the saved date and minute-based clock times', async () => {
    const onSave = vi.fn().mockResolvedValue(session);
    const onSaved = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderWithQueryClient(
      <SessionModal
        target={{ mode: 'edit', session }}
        programs={[]}
        sessionTypes={sessionTypes}
        onClose={vi.fn()}
        onSave={onSave}
        onSaved={onSaved}
      />,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Type' })).toHaveTextContent('Regular'));
    await user.click(screen.getByRole('button', { name: 'Type' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Guest Speaker' }));
    await user.clear(screen.getByRole('textbox', { name: 'Title' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Career Stories');
    await user.clear(screen.getByRole('textbox', { name: 'Description' }));
    fireEvent.change(screen.getByLabelText('Session Date'), { target: { value: '2026-12-22' } });
    fireEvent.submit(document.getElementById('session-form')!);

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(onSave).toHaveBeenCalledWith({
      id: session.id,
      sessionType: 'Guest Speaker', title: 'Career Stories', description: null,
      date: '2026-12-22', startTime: '17:00', endTime: '19:30',
    });
  });
});
