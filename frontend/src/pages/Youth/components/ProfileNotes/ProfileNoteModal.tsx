import { youthProfileNoteCategorySchema } from '../../../../../../backend/src/features/youth/contracts/youthProfileNote.schemas';
import NoteModal from '../../../../common/features/Notes/NoteModal/NoteModal';

import useProfileNoteModal, { type UseProfileNoteModalOptions } from './hooks/useProfileNoteModal';

import { YOUTH_PROFILE_NOTE_CATEGORY_LABELS } from '../../types';

const categoryOptions = youthProfileNoteCategorySchema.options.map(id => ({ id, name: YOUTH_PROFILE_NOTE_CATEGORY_LABELS[id] }));

interface ProfileNoteModalProps extends UseProfileNoteModalOptions {
  onClose: () => void;
}

/**
 * Edits supplied note values for the lifetime of its mounted dialog.
 * The opening owner keys this editor by youth and note identity.
 * @param props - Optional saved note, save action and close action.
 * @example <ProfileNoteModal note={note} onClose={close} onSave={saveNote} />
 */
export default function ProfileNoteModal(props: ProfileNoteModalProps) {
  const form = useProfileNoteModal(props);

  return (
    <NoteModal
      title={props.note ? 'Edit Profile Note' : 'Add Profile Note'}
      formId="profile-note-form"
      categoryLabel="Category"
      category={form.draft.category ?? ''}
      categoryOptions={categoryOptions}
      detailsField={form.register('details')}
      save={form.save}
      errors={form.errors}
      statusMessages={form.statusMessages}
      action={form.action}
      onCategoryChange={form.selectCategory}
      onSubmit={form.submit}
      onClose={props.onClose}
    />
  );
}
