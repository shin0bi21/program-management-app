import type { ReactElement } from 'react';
import NoteModal from '../../../../common/features/Notes/NoteModal/NoteModal';

import useProfileNoteModal from './hooks/useProfileNoteModal';
import type { SetYouthProfileNoteInput } from '../../api/youth.api';

import {
  YOUTH_PROFILE_NOTE_CATEGORIES,
  YOUTH_PROFILE_NOTE_CATEGORY_LABELS,
  type YouthProfileNote,
  type YouthProfileNoteCategory,
} from '../../types';

const categoryOptions = YOUTH_PROFILE_NOTE_CATEGORIES.map(id => ({ id, name: YOUTH_PROFILE_NOTE_CATEGORY_LABELS[id] }));

export interface ProfileNoteModalProps {
  note?: YouthProfileNote;
  /** Persists the note for the editor's youth and reconciles the page; rejects when the save fails. */
  onSave: (input: SetYouthProfileNoteInput) => Promise<void>;
  onClose: () => void;
}

/**
 * Edits supplied note values for the lifetime of its mounted dialog.
 * The opening owner keys this editor by youth and note identity.
 * @param props - Optional saved note, save action and close action.
 * @example <ProfileNoteModal note={note} onClose={close} onSave={saveNote} />
 */
export default function ProfileNoteModal({
  note,
  onClose,
  onSave,
}: ProfileNoteModalProps): ReactElement {
  const workflow = useProfileNoteModal({ note, onSave });

  return (
    <NoteModal
      isOpen
      title={note ? 'Edit Profile Note' : 'Add Profile Note'}
      formId="profile-note-form"
      categoryLabel="Category"
      category={workflow.draft.category}
      categoryOptions={categoryOptions}
      detailsField={workflow.detailsField}
      submitStatus={workflow.submitStatus}
      statusMessages={workflow.statusMessages}
      action={workflow.action}
      onCategoryChange={value => workflow.selectCategory(value as YouthProfileNoteCategory)}
      onSubmit={workflow.submit}
      onClose={onClose}
    />
  );
}
