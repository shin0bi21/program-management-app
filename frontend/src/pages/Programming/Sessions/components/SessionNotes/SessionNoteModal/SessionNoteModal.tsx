import NoteModal from '../../../../../../common/features/Notes/NoteModal/NoteModal';
import { sessionNoteCategoryOptions } from '../utils/sessionNoteCategories';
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
export default function SessionNoteModal(props: SessionNoteModalProps) {
  const form = useSessionNoteModal(props);

  return (
    <NoteModal
      title={props.note ? 'Edit Note' : 'Add Note'}
      formId="session-note-form"
      categoryLabel="Category"
      category={form.draft.category ?? ''}
      categoryOptions={sessionNoteCategoryOptions}
      detailsField={form.register('details')}
      save={form.save}
      errors={form.errors}
      statusMessages={form.statusMessages}
      action={form.action}
      onCategoryChange={form.selectCategory}
      onSubmit={form.submit}
      onClose={props.onClose}
    >
      {!props.hideYouthSelection && <SessionYouthChecklist
        enrollmentRequired={props.session.enrollmentRequired}
        roster={form.roster}
        selectedYouthIds={form.draft.youthIds ?? []}
        loading={form.rosterLoading}
        error={form.rosterError}
        onChange={form.selectYouthIds}
      />}
    </NoteModal>
  );
}
