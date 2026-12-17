import NoteModal from '../../../../common/features/Notes/NoteModal/NoteModal';

import useLeadNoteModal, { type UseLeadNoteModalOptions } from './hooks/useLeadNoteModal';

interface LeadNoteModalProps extends UseLeadNoteModalOptions {
  onClose: () => void;
}

/**
 * Adds or edits a follow-up note for a lead while the editor is mounted.
 * @param props - Optional saved note and close/save callbacks.
 * @example <LeadNoteModal note={note} onClose={close} onSave={save} />
 */
export default function LeadNoteModal(props: LeadNoteModalProps) {
  const form = useLeadNoteModal(props);

  return (
    <NoteModal
      title={props.note ? 'Edit Follow-up Note' : 'Add Follow-up Note'}
      formId="lead-note-form"
      categoryLabel="Category"
      category="follow_up"
      categoryOptions={[{ id: 'follow_up', name: 'Follow-up' }]}
      detailsField={form.register('details')}
      save={form.save}
      errors={form.errors}
      statusMessages={form.statusMessages}
      action={form.action}
      maxLength={500}
      onSubmit={form.submit}
      onClose={props.onClose}
    />
  );
}
