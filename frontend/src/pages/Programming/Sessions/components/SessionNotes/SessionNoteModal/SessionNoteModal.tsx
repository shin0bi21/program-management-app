import type { ReactElement } from 'react';
import NoteModal from '../../../../../../common/features/Notes/NoteModal/NoteModal';
import type { SessionNoteCategory } from '../../../types';
import { sessionNoteCategoryOptions } from '../../../utils/sessionNoteCategories';
import useSessionNoteModal, { type UseSessionNoteModalOptions } from './hooks/useSessionNoteModal';
import SessionYouthChecklist from './SessionYouthChecklist';
import './SessionNoteModal.css';

interface SessionNoteModalProps extends UseSessionNoteModalOptions {
  onClose: () => void;
}

/**
 * Edits one session note until close or completion of shared save feedback.
 * Callers mount this modal only while open (e.g. `{target && <SessionNoteModal key={targetKey} ... />}`).
 * @param props - Supplied draft values, selector visibility, and save/close callbacks.
 * @example <SessionNoteModal session={session} note={note} onSave={save} onClose={close} />
 */
export default function SessionNoteModal({
  session,
  note = null,
  youthId,
  hideYouthSelection = false,
  onSave,
  onClose,
}: SessionNoteModalProps): ReactElement {
  const workflow = useSessionNoteModal({
    session,
    note,
    youthId,
    hideYouthSelection,
    onSave,
  });

  return (
    <NoteModal
      isOpen
      title={note ? 'Edit Note' : 'Add Note'}
      formId="session-note-form"
      categoryLabel="Category"
      category={workflow.draft.category}
      categoryOptions={sessionNoteCategoryOptions}
      detailsField={workflow.detailsField}
      submitStatus={workflow.submitStatus}
      statusMessages={workflow.statusMessages}
      action={workflow.action}
      onCategoryChange={value => workflow.updateCategory(value as SessionNoteCategory)}
      onSubmit={workflow.submit}
      onClose={onClose}
    >
      {!hideYouthSelection && <SessionYouthChecklist
        enrollmentRequired={session.enrollmentRequired}
        roster={workflow.roster}
        selectedYouthIds={workflow.draft.youthIds}
        loading={workflow.rosterLoading}
        error={workflow.rosterError}
        disabled={workflow.isFormLocked}
        onToggle={workflow.toggleYouth}
      />}
    </NoteModal>
  );
}
