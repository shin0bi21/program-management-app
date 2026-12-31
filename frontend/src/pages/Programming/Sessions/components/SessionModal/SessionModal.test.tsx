import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgram } from '../../../../../tests/factories/program';
import { makeProgramSession } from '../../../../../tests/factories/session';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import type { SessionReferenceData } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { getSessionReferenceData, setSession } from '../../api/sessions.api';
import SessionModal, { type SessionModalProps } from './SessionModal';

vi.mock('../../api/sessions.api', () => ({ getSessionReferenceData: vi.fn(), setSession: vi.fn() }));

const session = makeProgramSession({
  programId: '00000000-0000-4000-8000-000000000001',
  date: '2026-12-21', startTime: '17:00', endTime: '19:30', description: 'Practice session',
});
const programs = [{ ...makeProgram({ id: session.programId, title: 'Art' }), nextSessionDate: '2026-12-22' }];
const sessionTypes: SessionReferenceData['sessionTypes'] = [
  { id: 'Regular', name: 'Regular' },
];

describe('SessionModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionReferenceData).mockResolvedValue({ programs, sessionTypes, statuses: [] });
  });

  it('saves a new session and hands back the saved record', async () => {
    vi.mocked(setSession).mockResolvedValue(session);
    const onSaved = vi.fn<SessionModalProps['onSaved']>();
    renderOpenModal(SessionModal, { context: { programId: session.programId, date: '2026-12-21' }, onSaved });

    fireEvent.click(await screen.findByRole('combobox', { name: 'Type' }));
    fireEvent.click(screen.getByRole('option', { name: 'Regular' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Workshop' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(session));
    expect(setSession).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      programId: session.programId, sessionType: 'Regular', title: 'Workshop', date: '2026-12-21', description: null,
    }), undefined);
  });

  it('saves an edited session, storing a cleared description as empty', async () => {
    const saved = { ...session, description: null };
    vi.mocked(setSession).mockResolvedValue(saved);
    const onSaved = vi.fn<SessionModalProps['onSaved']>();
    renderOpenModal(SessionModal, { session, onSaved });

    fireEvent.change(await screen.findByRole('textbox', { name: 'Description' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setSession).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ description: null }), session.id);
  });

  it('keeps the form open and reports nothing when the save fails', async () => {
    vi.mocked(setSession).mockRejectedValue(new Error('offline'));
    const onSaved = vi.fn<SessionModalProps['onSaved']>();
    renderOpenModal(SessionModal, { session, onSaved });

    await screen.findByLabelText('Title');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows loading and recovers when the session options fail to load', async () => {
    vi.mocked(getSessionReferenceData).mockRejectedValueOnce(new Error('Offline'));
    renderOpenModal(SessionModal, { session, onSaved: vi.fn() });
    expect(screen.getByText('Loading session options…')).toBeInTheDocument();
    expect(await screen.findByText('Could not load Sessions reference data.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('combobox', { name: 'Type' })).toHaveValue('Regular');
  });
});
