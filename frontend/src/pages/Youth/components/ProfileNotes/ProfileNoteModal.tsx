import { youthProfileNoteCategorySchema, type SetYouthProfileNoteInput, type YouthProfileNote } from '../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import Modal, { type ModalContentProps } from '../../../../common/components/Modal/Modal';
import NoteForm from '../../../../common/features/Notes/NoteForm/NoteForm';
import useProfileNoteModal from './hooks/useProfileNoteModal';
import { YOUTH_PROFILE_NOTE_CATEGORY_LABELS } from '../../types';

const categoryOptions = youthProfileNoteCategorySchema.options.map(id => ({ id, name: YOUTH_PROFILE_NOTE_CATEGORY_LABELS[id] }));

export interface ProfileNoteModalProps {
  note?: YouthProfileNote;
  onSave: (input: SetYouthProfileNoteInput) => Promise<void>;
}

/** Opens a new or existing profile note with its save action. */
export default function ProfileNoteModal(data: ProfileNoteModalProps) {
  return <Modal
    data={data}
    title={data.note ? 'Edit Profile Note' : 'Add Profile Note'}
    content={ProfileNoteForm}
    onSave={input => data.onSave(input)}
    successMessage={() => data.note ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Collects and validates the category and details for the note. */
function ProfileNoteForm(props: ModalContentProps<ProfileNoteModalProps, SetYouthProfileNoteInput>) {
  const form = useProfileNoteModal(props.data);

  return <NoteForm
    formId={props.formId}
    formRef={props.formRef}
    categoryLabel="Category"
    category={form.draft.category ?? ''}
    categoryOptions={categoryOptions}
    detailsField={form.register('details')}
    errors={form.errors}
    onCategoryChange={form.selectCategory}
    onSubmit={form.handleSubmit(props.onSave)}
  />;
}
