import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../tests/factories/session';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import type { SessionReferenceData } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import SessionModal from './SessionModal';

const session = makeProgramSession({
  programId: '00000000-0000-4000-8000-000000000001',
  date: '2026-12-21', startTime: '17:00', endTime: '19:30', description: 'Practice session',
});
const sessionTypes: SessionReferenceData['sessionTypes'] = [
  { id: 'Regular', name: 'Regular' },
  { id: 'Guest Speaker', name: 'Guest Speaker' },
];

vi.mock('../../hooks/data/useSessionReferenceData', () => ({
  useSessionSchedulingReferences: () => ({ data: { programs: [], sessionTypes } }),
}));

describe('SessionModal', () => {
  it('submits edits with the saved date and minute-based clock times', async () => {
    const onSave = vi.fn<ComponentProps<typeof SessionModal>['onSave']>().mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderOpenModal(SessionModal, { target: { mode: 'edit', session }, onSave });

    expect(screen.getByRole('button', { name: 'Type' })).toHaveTextContent('Regular');
    await user.click(screen.getByRole('button', { name: 'Type' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Guest Speaker' }));
    await user.clear(screen.getByRole('textbox', { name: 'Title' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Career Stories');
    await user.clear(screen.getByRole('textbox', { name: 'Description' }));
    fireEvent.change(screen.getByLabelText('Session Date'), { target: { value: '2026-12-22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave).toHaveBeenCalledWith({
      sessionType: 'Guest Speaker', title: 'Career Stories', description: null,
      date: '2026-12-22', startTime: '17:00', endTime: '19:30',
    }, session.id);
  });
});
