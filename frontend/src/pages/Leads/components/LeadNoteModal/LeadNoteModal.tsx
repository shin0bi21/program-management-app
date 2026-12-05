import type { ReactElement } from 'react';
import NoteModal from '../../../../common/features/Notes/NoteModal/NoteModal';

import type { LeadNote } from '../../types';

import useLeadNoteModal from './hooks/useLeadNoteModal';

interface LeadNoteModalProps {
  note?: LeadNote;
  onClose: () => void;
  onSave: (details: LeadNote['details']) => Promise<void>;
}

/**
 * Adds or edits a follow-up note for a lead while the editor is mounted.
 * @param props - Optional saved note and close/save callbacks.
 * @example <LeadNoteModal note={note} onClose={close} onSave={save} />
 */
export default function LeadNoteModal({
  note,
  onClose,
  onSave,
}: LeadNoteModalProps): ReactElement {
  const workflow = useLeadNoteModal({ note, onSave });

  return (
    <NoteModal
      isOpen
      title={note ? 'Edit Follow-up Note' : 'Add Follow-up Note'}
      formId="lead-note-form"
      categoryLabel="Category"
      category="follow_up"
      categoryOptions={[{ id: 'follow_up', name: 'Follow-up' }]}
      categoryDisabled
      detailsField={workflow.detailsField}
      submitStatus={workflow.submitStatus}
      statusMessages={workflow.statusMessages}
      action={workflow.action}
      maxLength={500}
      onCategoryChange={() => undefined}
      onSubmit={workflow.submit}
      onClose={onClose}
    />
  );
}
