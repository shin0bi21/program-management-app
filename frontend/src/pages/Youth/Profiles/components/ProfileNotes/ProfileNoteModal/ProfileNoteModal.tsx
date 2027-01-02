import type { SetYouthProfileNoteInput } from '../../../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import Modal, { type ModalContentProps } from '../../../../../../common/components/Modal/Modal';
import NoteForm from '../../../../../../common/features/Notes/NoteForm/NoteForm';
import useProfileNoteModal, { type UseProfileNoteModalOptions } from './hooks/useProfileNoteModal';

export interface ProfileNoteModalProps extends UseProfileNoteModalOptions {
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
  const { note } = props.data;

  return <NoteForm
    formId={props.formId}
    formRef={props.formRef}
    categoryLabel="Category"
    category={form.draft.category ?? ''}
    categoryOptions={form.categoryOptions}
    savedCategory={note && { id: note.category, label: note.categoryLabel }}
    detailsField={form.register('details')}
    errors={form.errors}
    onCategoryChange={form.selectCategory}
    onSubmit={form.handleSubmit(props.onSave)}
  />;
}
