import { fireEvent, screen, waitFor } from '@testing-library/react';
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
];

describe('SessionModal', () => {
  beforeEach(() => {
    vi.mocked(getSessionReferenceData).mockResolvedValue({ programs: [], sessionTypes, statuses: [] });
  });

  it('saves a cleared description as empty', async () => {
    const onSave = vi.fn<SessionModalProps['onSave']>().mockResolvedValue(undefined);
    renderOpenModal(SessionModal, { session, onSave });

    fireEvent.change(await screen.findByRole('textbox', { name: 'Description' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ description: null }), session));
  });

  it('shows loading and recovers when the session options fail to load', async () => {
    vi.mocked(getSessionReferenceData).mockRejectedValueOnce(new Error('Offline'));
    renderOpenModal(SessionModal, { session, onSave: vi.fn() });
    expect(screen.getByText('Loading session options…')).toBeInTheDocument();
    expect(await screen.findByText('Could not load Sessions reference data.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('combobox', { name: 'Type' })).toHaveValue('Regular');
  });
});
