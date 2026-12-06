import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../../tests/factories/session';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import { getSessionRoster } from '../../../api/sessions.api';
import type { SessionNote } from '../../../types';
import useSessionNoteModal from './useSessionNoteModal';

vi.mock('../../../api/sessions.api', () => ({
  getSessionRoster: vi.fn(),
}));

const session = makeProgramSession();
const note: SessionNote = {
  id: 'note-1',
  sessionId: session.id,
  category: 'achievement',
  details: 'Original details.',
  createdAt: '2026-08-19T12:00:00.000Z',
  updatedAt: '2026-08-19T12:00:00.000Z',
  createdByName: 'Admin User',
  youth: [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson' }],
};

/**
 * Isolates roster queries for each note workflow example.
 * @example renderHook(useExample, { wrapper: wrapper() })
 */
function wrapper() {
  return createQueryClientWrapper(createTestQueryClient());
}

describe('useSessionNoteModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionRoster).mockResolvedValue([]);
  });

  it('initializes an edit target and submits its normalized update command', async () => {
    const onSave = vi.fn<Parameters<typeof useSessionNoteModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useSessionNoteModal({
      session,
      note,
      youthId: 'other-youth',
      onSave,
    }), { wrapper: wrapper() });

    expect(result.current.draft).toEqual({
      category: 'achievement',
      details: 'Original details.',
      youthIds: ['youth-1'],
    });
    act(() => {
      result.current.setValue('details', '  Updated details.  ');
    });
    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      category: 'achievement',
      details: 'Updated details.',
      youthIds: ['youth-1'],
    });
  });

  it('loads optional roster links and saves the selected youth', async () => {
    vi.mocked(getSessionRoster).mockResolvedValue([
      { youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson', status: null, notes: null },
    ]);
    const onSave = vi.fn<Parameters<typeof useSessionNoteModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useSessionNoteModal({
      session,
      youthId: 'youth-1',
      onSave,
    }), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.roster).toHaveLength(1));
    act(() => { result.current.setValue('details', 'Attendance follow-up'); result.current.updateCategory('general'); });
    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      category: 'general',
      details: 'Attendance follow-up',
      youthIds: ['youth-1'],
    });
  });

  it('rejects a blank note before calling onSave', async () => {
    const onSave = vi.fn<Parameters<typeof useSessionNoteModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useSessionNoteModal({
      session,
      onSave,
    }), { wrapper: wrapper() });

    await act(async () => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe('Enter a note.');
  });

  it('reports a save failure and allows a retry', async () => {
    const onSave = vi.fn<Parameters<typeof useSessionNoteModal>[0]['onSave']>()
      .mockRejectedValueOnce(new Error('Save failed'))
      .mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useSessionNoteModal({
      session,
      onSave,
    }), { wrapper: wrapper() });
    act(() => { result.current.setValue('details', 'Retry this note'); result.current.updateCategory('general'); });

    await act(async () => result.current.submit());

    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe('Save failed');

    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledTimes(2);
    expect(result.current.submitStatus).toBe('success');
  });
});
