import type { LeadNote } from '../../../../../../../backend/src/features/outreach/leads/notes/contracts/leadNote.schemas';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import NoteForm from '../../../../../common/features/Notes/NoteForm/NoteForm';

import useLeadNoteModal, { type UseLeadNoteModalOptions } from './hooks/useLeadNoteModal';

interface LeadNoteModalProps extends UseLeadNoteModalOptions {
  onSave: (details: LeadNote['details']) => Promise<void>;
}

/**
 * Supplies the follow-up note editor and its submit action for one opening.
 * @param data - The note being edited, if any, and the action that saves its text.
 * @example openModal(LeadNoteModal, { note, onSave: saveNote })
 */
export default function LeadNoteModal(data: LeadNoteModalProps) {
  return <Modal
    data={data}
    title={data.note ? 'Edit Follow-up Note' : 'Add Follow-up Note'}
    content={LeadNoteForm}
    onSave={details => data.onSave(details)}
    successMessage={() => data.note ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Validates the follow-up draft and submits its text with the fixed category. */
function LeadNoteForm(props: ModalContentProps<LeadNoteModalProps, LeadNote['details']>) {
  const form = useLeadNoteModal(props.data);

  return <NoteForm
    formId={props.formId}
    formRef={props.formRef}
    categoryLabel="Category"
    category="follow_up"
    categoryOptions={[{ id: 'follow_up', name: 'Follow-up' }]}
    savedCategory={undefined}
    detailsField={form.register('details')}
    errors={form.errors}
    maxLength={500}
    onSubmit={form.handleSubmit(({ details }) => props.onSave(details))}
  />;
}
