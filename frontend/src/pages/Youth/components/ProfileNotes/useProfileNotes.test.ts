import type { ComponentProps } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  deleteYouthProfileNote,
  setYouthProfileNote,
} from '../../api/youth.api';
import type { YouthProfileNote } from '../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import type ConfirmModal from '../../../../common/components/ConfirmModal/ConfirmModal';
import type { ProfileNoteModalProps } from './ProfileNoteModal/ProfileNoteModal';
import useProfileNotes, { profileNotesQueryKey } from './useProfileNotes';

vi.mock('../../api/youth.api', () => ({
  deleteYouthProfileNote: vi.fn(),
  setYouthProfileNote: vi.fn(),
}));

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

const note: YouthProfileNote = {
  id: 'note-1',
  youthId: 'youth-1',
  category: 'health',
  categoryLabel: 'Health',
  details: 'Allergy plan',
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
};

describe('useProfileNotes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deleteYouthProfileNote).mockResolvedValue(undefined);
  });

  it('deletes the selected note and removes it from the cache', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(profileNotesQueryKey('youth-1'), [note]);
    const { result } = renderHook(() => useProfileNotes('youth-1'), {
      wrapper: createQueryClientWrapper(queryClient),
    });

    act(() => result.current.requestDelete(note));

    await act(async () => (openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>).onConfirm());

    expect(deleteYouthProfileNote).toHaveBeenCalledWith('youth-1', 'note-1');
    expect(queryClient.getQueryData(profileNotesQueryKey('youth-1'))).toEqual([]);
  });

  it('replaces the saved note in the dashboard cache after an edit', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(profileNotesQueryKey('youth-1'), [note]);
    const { result } = renderHook(() => useProfileNotes('youth-1'), {
      wrapper: createQueryClientWrapper(queryClient),
    });

    const savedNote = { ...note, details: 'Updated allergy plan' };
    vi.mocked(setYouthProfileNote).mockResolvedValue(savedNote);
    act(() => result.current.openEditor(note));
    await act(() => (openModal.mock.lastCall?.[1] as ProfileNoteModalProps).onSave({ category: 'health', details: 'Updated allergy plan' }));

    expect(setYouthProfileNote).toHaveBeenCalledWith('youth-1', { category: 'health', details: 'Updated allergy plan' }, 'note-1');
    expect(queryClient.getQueryData(profileNotesQueryKey('youth-1'))).toEqual([savedNote]);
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
    await act(() => (openModal.mock.lastCall?.[1] as ProfileNoteModalProps).onSave({ category: 'general', details: 'Allergy plan' }));

    expect(setYouthProfileNote).toHaveBeenCalledWith('youth-2', { category: 'general', details: 'Allergy plan' }, undefined);
    expect(queryClient.getQueryData(profileNotesQueryKey('youth-2'))).toEqual([createdNote, note]);
  });
});
