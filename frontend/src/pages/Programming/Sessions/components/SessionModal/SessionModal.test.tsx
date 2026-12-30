import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../tests/factories/session';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import type { SessionReferenceData } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { getSessionReferenceData } from '../../api/sessions.api';
import SessionModal, { type SessionModalProps } from './SessionModal';

vi.mock('../../api/sessions.api', () => ({ getSessionReferenceData: vi.fn() }));

const session = makeProgramSession({
  programId: '00000000-0000-4000-8000-000000000001',
  date: '2026-12-21', startTime: '17:00', endTime: '19:30', description: 'Practice session',
});
const sessionTypes: SessionReferenceData['sessionTypes'] = [
  { id: 'Regular', name: 'Regular' },
  { id: 'Guest Speaker', name: 'Guest Speaker' },
];

describe('SessionModal', () => {
  beforeEach(() => {
    vi.mocked(getSessionReferenceData).mockResolvedValue({ programs: [], sessionTypes, statuses: [] });
  });

  it('shows loading and recovers when the session options fail to load', async () => {
    vi.mocked(getSessionReferenceData).mockRejectedValueOnce(new Error('Offline'));
    renderOpenModal(SessionModal, { session, onSave: vi.fn() });
    expect(screen.getByText('Loading session options…')).toBeInTheDocument();
    expect(await screen.findByText('Could not load Sessions reference data.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('combobox', { name: 'Type' })).toHaveValue('Regular');
  });

  it('submits edits with the saved date and minute-based clock times', async () => {
    const onSave = vi.fn<SessionModalProps['onSave']>().mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderOpenModal(SessionModal, { session, onSave });

    expect(await screen.findByRole('combobox', { name: 'Type' })).toHaveValue('Regular');
    await user.click(screen.getByRole('combobox', { name: 'Type' }));
    await user.click(screen.getByRole('option', { name: 'Guest Speaker' }));
    await user.clear(screen.getByRole('textbox', { name: 'Title' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Career Stories');
    await user.clear(screen.getByRole('textbox', { name: 'Description' }));
    fireEvent.change(screen.getByLabelText('Session Date'), { target: { value: '2026-12-22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave).toHaveBeenCalledWith({
      programId: session.programId, sessionType: 'Guest Speaker', title: 'Career Stories', description: null,
      date: '2026-12-22', startTime: '17:00', endTime: '19:30',
    }, session);
  });
});
