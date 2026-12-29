import NoteForm from '../../../../../../common/features/Notes/NoteForm/NoteForm';
import Modal, { type ModalContentProps } from '../../../../../../common/components/Modal/Modal';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionNote, SetSessionNoteInput } from '../../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import useSessionNoteModal from './hooks/useSessionNoteModal';
import SessionYouthChecklist from './SessionYouthChecklist';

export interface SessionNoteModalProps {
  session: Pick<Session, 'id' | 'enrollmentRequired'>;
  note?: SessionNote | null;
  youthId?: string;
  hideYouthSelection?: boolean;
  onSave: (input: SetSessionNoteInput) => Promise<void>;
}

/** Supplies the session note draft and its submit action. */
export default function SessionNoteModal(data: SessionNoteModalProps) {
  return <Modal
    data={data}
    title={data.note ? 'Edit Note' : 'Add Note'}
    content={SessionNoteForm}
    onSave={input => data.onSave(input)}
    successMessage={() => data.note ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Validates a note and any optional youth links. */
function SessionNoteForm(props: ModalContentProps<SessionNoteModalProps, SetSessionNoteInput>) {
  const form = useSessionNoteModal(props.data);
  const { note } = props.data;

  return <NoteForm
    formId={props.formId}
    formRef={props.formRef}
    categoryLabel="Category"
    category={form.draft.category ?? ''}
    categoryOptions={form.categoryOptions}
    savedCategory={note ? { id: note.category, label: note.categoryLabel } : undefined}
    detailsField={form.register('details')}
    errors={form.errors}
    onCategoryChange={form.selectCategory}
    onSubmit={form.handleSubmit(props.onSave)}
  >
    {!props.data.hideYouthSelection && <SessionYouthChecklist
      enrollmentRequired={props.data.session.enrollmentRequired}
      roster={form.roster}
      savedYouth={note?.youth}
      selectedYouthIds={form.draft.youthIds ?? []}
      loading={form.rosterLoading}
      error={form.rosterError}
      onChange={form.selectYouthIds}
    />}
  </NoteForm>;
}
