import type { SetYouthProfileNoteInput, YouthProfileNote } from '../../../../../../backend/src/features/youth/contracts/youthProfileNote.schemas';
import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  deleteYouthProfileNote,
  setYouthProfileNote,
} from '../../api/youth.api';
import ConfirmModal from '../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../common/components/Modal/hooks/useOpenModal';
import ProfileNoteModal, { type ProfileNoteModalProps } from './ProfileNoteModal';
import ProfileNoteDetailsModal from './ProfileNoteDetailsModal';

/**
 * Identifies the saved profile notes for one youth.
 * @param youthId - Selected youth ID, or null before a selection is made.
 * @example profileNotesQueryKey('youth-1') // ['youth-profile-notes', 'youth-1']
 */
export const profileNotesQueryKey = (youthId: string | null) => ['youth-profile-notes', youthId] as const;

/**
 * Opens profile-note dialogs and reconciles saved notes for their youth.
 * @param selectedYouthId - Current selection. A row can supply a different youth ID when adding.
 * @param canManage - Whether the details dialog offers editing.
 * @example useProfileNotes(selectedYouthId, canWrite).openEditor('new', row.id)
 */
export default function useProfileNotes(selectedYouthId: string | null, canManage: boolean) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal(selectedYouthId ?? undefined);

  /** Supplies the note and binds the save to its youth and note IDs. */
  const editorProps = useCallback((youthId: string, note?: YouthProfileNote): ProfileNoteModalProps => ({
    note,
    onSave: async (input: SetYouthProfileNoteInput) => {
      const saved = await setYouthProfileNote(youthId, input, note?.id);

      queryClient.setQueryData<YouthProfileNote[]>(profileNotesQueryKey(youthId), current => {
        const notes = current ?? [];
        const exists = notes.some(item => item.id === saved.id);
        return exists ? notes.map(item => item.id === saved.id ? saved : item) : [saved, ...notes];
      });
    },
  }), [queryClient]);

  /** Opens a blank or saved note from the page or dashboard row. */
  const openEditor = useCallback((note: YouthProfileNote | 'new', youthId = selectedYouthId) => {
    if (!youthId) throw new Error('A selected youth profile is required to edit profile notes');

    openModal(ProfileNoteModal, editorProps(youthId, note === 'new' ? undefined : note));
  }, [editorProps, openModal, selectedYouthId]);

  /** Confirms deletion from the dashboard row and removes the saved note from the cache. */
  const requestDelete = (note: YouthProfileNote) => {
    openModal(ConfirmModal, {
      title: 'Delete Profile Note',
      message: 'Delete this profile note? This cannot be undone.',
      action: 'delete',
      onConfirm: async () => {
        await deleteYouthProfileNote(note.youthId, note.id);
        queryClient.setQueryData<YouthProfileNote[]>(profileNotesQueryKey(note.youthId), current =>
          current?.filter(candidate => candidate.id !== note.id) ?? [],
        );
      },
    });
  };

  return {
    openEditor,
    openDetails: (note: YouthProfileNote) => openModal(ProfileNoteDetailsModal, {
      note,
      editor: canManage ? editorProps(note.youthId, note) : undefined,
    }),
    requestDelete,
  };
}
