import type { SetYouthProfileNoteInput, YouthProfileNote } from '../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  deleteYouthProfileNote,
  setYouthProfileNote,
} from '../../api/youth.api';
import ConfirmModal from '../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../common/components/Modal/hooks/useOpenModal';
import ProfileNoteModal, { type ProfileNoteModalProps } from './ProfileNoteModal/ProfileNoteModal';
import ProfileNoteDetailsModal from './ProfileNoteDetailsModal/ProfileNoteDetailsModal';

/**
 * Identifies the saved profile notes for one youth.
 * @param youthId - Selected youth ID, or null before a selection is made.
 * @example profileNotesQueryKey('youth-1') // ['youth-profile-notes', 'youth-1']
 */
export const profileNotesQueryKey = (youthId: string | null) => ['youth-profile-notes', youthId] as const;

/**
 * Opens profile-note dialogs and reloads that youth's notes after a save or delete.
 * @param selectedYouthId - Current selection. A row can supply a different youth ID when adding.
 * @example useProfileNotes(selectedYouthId).openEditor('new', row.id)
 */
export default function useProfileNotes(selectedYouthId: string | null) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal(selectedYouthId ?? undefined);

  /** Supplies the note and binds the save to its youth and note IDs. */
  const editorProps = useCallback((youthId: string, note?: YouthProfileNote): ProfileNoteModalProps => ({
    note,
    onSave: async (input: SetYouthProfileNoteInput) => {
      await setYouthProfileNote(youthId, input, note?.id);
      await queryClient.invalidateQueries({ queryKey: profileNotesQueryKey(youthId) });
    },
  }), [queryClient]);

  /** Opens a blank or saved note from the page or dashboard row. */
  const openEditor = useCallback((note: YouthProfileNote | 'new', youthId = selectedYouthId) => {
    if (!youthId) throw new Error('A selected youth profile is required to edit profile notes');

    openModal(ProfileNoteModal, editorProps(youthId, note === 'new' ? undefined : note));
  }, [editorProps, openModal, selectedYouthId]);

  /** Confirms deletion from the dashboard row and reloads the youth's notes. */
  const requestDelete = (note: YouthProfileNote) => {
    openModal(ConfirmModal, {
      title: 'Delete Profile Note',
      message: 'Delete this profile note? This cannot be undone.',
      action: 'delete',
      onConfirm: async () => {
        await deleteYouthProfileNote(note.youthId, note.id);
        await queryClient.invalidateQueries({ queryKey: profileNotesQueryKey(note.youthId) });
      },
    });
  };

  return {
    openEditor,
    openDetails: (note: YouthProfileNote) => openModal(ProfileNoteDetailsModal, note),
    requestDelete,
  };
}
