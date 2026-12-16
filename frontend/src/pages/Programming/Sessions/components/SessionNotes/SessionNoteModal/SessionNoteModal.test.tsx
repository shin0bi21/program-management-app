import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../../tests/factories/session';
import { renderWithQueryClient as render } from '../../../../../../tests/queryClientTestUtils';
import SessionNoteModal from './SessionNoteModal';

vi.mock('../../../api/sessions.api', () => ({
  getSessionRoster: vi.fn().mockReturnValue(new Promise(() => {})),
}));

describe('SessionNoteModal', () => {
  it('submits a note while the optional roster loads', async () => {
    const session = makeProgramSession();
    const onSave = vi.fn<ComponentProps<typeof SessionNoteModal>['onSave']>().mockResolvedValue(undefined);
    render(<SessionNoteModal session={session} onClose={vi.fn()} onSave={onSave} />);

    fireEvent.click(screen.getByRole('button', { name: 'Category' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Behaviour' }));
    const noteInput = screen.getByRole('textbox', { name: 'Note *' });
    fireEvent.change(noteInput, { target: { value: 'Led discussion.' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith({
      category: 'behaviour',
      details: 'Led discussion.',
      youthIds: [],
    }));
  });
});
