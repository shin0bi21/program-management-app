import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../../../tests/factories/session';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../../tests/queryClientTestUtils';
import { getSessionNoteReferenceData, getSessionRoster } from '../../../../api/sessions.api';
import type { SessionNote } from '../../../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import useSessionNoteModal from './useSessionNoteModal';

vi.mock('../../../../api/sessions.api', () => ({
  getSessionNoteReferenceData: vi.fn(),
  getSessionRoster: vi.fn(),
}));

type SaveSessionNote = Parameters<ReturnType<typeof useSessionNoteModal>['handleSubmit']>[0];

const session = makeProgramSession();
const firstYouthId = '00000000-0000-4000-8000-000000000001';
const secondYouthId = '00000000-0000-4000-8000-000000000002';
const thirdYouthId = '00000000-0000-4000-8000-000000000003';
const note: SessionNote = {
  id: 'note-1',
  sessionId: session.id,
  category: 'achievement',
  categoryLabel: 'Achievement',
  details: 'Original details.',
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
  youth: [{ youthId: firstYouthId, firstName: 'Maya', lastName: 'Thompson' }],
};

describe('useSessionNoteModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionRoster).mockResolvedValue([]);
    vi.mocked(getSessionNoteReferenceData).mockResolvedValue({
      categories: [
        { id: 'general', name: 'General' },
        { id: 'attendance', name: 'Attendance' },
        { id: 'behaviour', name: 'Behaviour' },
        { id: 'achievement', name: 'Achievement' },
      ],
    });
  });

  it('initializes an edit target and saves the updated youth links', async () => {
    const onSave = vi.fn<SaveSessionNote>();
    const { result } = renderHook(() => useSessionNoteModal({
      session,
      note,
      youthId: 'other-youth',
    }), { wrapper: wrapper() });

    expect(result.current.draft).toEqual({
      category: 'achievement',
      details: 'Original details.',
      youthIds: [firstYouthId],
    });

    await act(() => result.current.selectYouthIds([secondYouthId, thirdYouthId]));
    await act(async () => result.current.handleSubmit(onSave)());

    await waitFor(() => expect(onSave.mock.lastCall?.[0]).toEqual({
      category: 'achievement',
      details: 'Original details.',
      youthIds: [secondYouthId, thirdYouthId],
    }));
  });

  it('loads optional roster links and preselects the context youth', async () => {
    vi.mocked(getSessionRoster).mockResolvedValue([
      { youthId: firstYouthId, firstName: 'Maya', lastName: 'Thompson', status: null, notes: null },
    ]);
    const { result } = renderHook(() => useSessionNoteModal({
      session,
      youthId: firstYouthId,
    }), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.roster).toHaveLength(1));
    expect(result.current.draft.youthIds).toEqual([firstYouthId]);
  });
});

/**
 * Isolates roster queries for each note workflow example.
 * @example renderHook(useExample, { wrapper: wrapper() })
 */
function wrapper() {
  return createQueryClientWrapper(createTestQueryClient());
}
