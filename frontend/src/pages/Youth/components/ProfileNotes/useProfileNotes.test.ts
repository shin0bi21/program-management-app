import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  deleteYouthProfileNote,
  setYouthProfileNote,
} from '../../api/youth.api';
import type { YouthProfileNote } from '../../../../../../backend/src/features/youth/contracts/youthProfileNote.schemas';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import useProfileNotes, { profileNotesQueryKey } from './useProfileNotes';

vi.mock('../../api/youth.api', () => ({
  deleteYouthProfileNote: vi.fn(),
  setYouthProfileNote: vi.fn(),
}));

const note: YouthProfileNote = {
  id: 'note-1',
  youthId: 'youth-1',
  category: 'health',
  details: 'Allergy plan',
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
};

describe('useProfileNotes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deleteYouthProfileNote).mockResolvedValue(undefined);
  });

  it('owns details, confirmation, deletion, and cache removal', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(profileNotesQueryKey('youth-1'), [note]);
    const { result } = renderHook(() => useProfileNotes('youth-1'), {
      wrapper: createQueryClientWrapper(queryClient),
    });

    act(() => result.current.requestDelete(note));
    expect(result.current.selectedNote).toBe(note);
    expect(result.current.confirmAction?.title).toBe('Delete Profile Note');

    await act(async () => result.current.confirmAction?.onConfirm());

    expect(deleteYouthProfileNote).toHaveBeenCalledWith('youth-1', 'note-1');
    expect(queryClient.getQueryData(profileNotesQueryKey('youth-1'))).toEqual([]);
    expect(result.current.selectedNote).toBeNull();
    expect(result.current.confirmAction).not.toBeNull();
    act(() => result.current.closeConfirmation());
    expect(result.current.confirmAction).toBeNull();
  });

  it('saves an edit and reconciles it without closing the editor before its success lifecycle completes', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(profileNotesQueryKey('youth-1'), [note]);
    const { result } = renderHook(() => useProfileNotes('youth-1'), {
      wrapper: createQueryClientWrapper(queryClient),
    });

    const savedNote = { ...note, details: 'Updated allergy plan' };
    vi.mocked(setYouthProfileNote).mockResolvedValue(savedNote);
    act(() => result.current.openEditor(note));
    await act(() => result.current.saveNote({ category: 'health', details: 'Updated allergy plan' }));

    expect(setYouthProfileNote).toHaveBeenCalledWith('youth-1', { category: 'health', details: 'Updated allergy plan' }, 'note-1');
    expect(queryClient.getQueryData(profileNotesQueryKey('youth-1'))).toEqual([savedNote]);
    expect(result.current.editorTarget).toEqual({ youthId: 'youth-1', note });
    expect(result.current.selectedNote).toEqual(savedNote);

    act(() => result.current.closeEditor());

    expect(result.current.editorTarget).toBeNull();
    expect(result.current.selectedNote).toEqual(savedNote);
  });

  it('creates a note for a row-supplied youth and adds it first', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(profileNotesQueryKey('youth-2'), [note]);
    const { result } = renderHook(() => useProfileNotes('youth-1'), {
      wrapper: createQueryClientWrapper(queryClient),
    });

    const createdNote = { ...note, id: 'note-2', youthId: 'youth-2', category: 'general' as const };
    vi.mocked(setYouthProfileNote).mockResolvedValue(createdNote);
    act(() => result.current.openEditor('new', 'youth-2'));
    await act(() => result.current.saveNote({ category: 'general', details: 'Allergy plan' }));

    expect(setYouthProfileNote).toHaveBeenCalledWith('youth-2', { category: 'general', details: 'Allergy plan' }, undefined);
    expect(queryClient.getQueryData(profileNotesQueryKey('youth-2'))).toEqual([createdNote, note]);
    expect(result.current.selectedNote).toBeNull();
  });
});
