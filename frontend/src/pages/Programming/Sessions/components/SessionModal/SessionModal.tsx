import type { CreateSessionInput, Session, SessionReferenceData, SetSessionInput } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import { useSessionSchedulingReferences } from '../../hooks/data/useSessionReferenceData';
import useSessionModal from './hooks/useSessionModal';

export type SessionModalTarget =
  | { mode: 'add'; context: Partial<Pick<Session, 'programId' | 'date'>> }
  | { mode: 'edit'; session: Session };

export type SessionModalProps =
  | { target: { mode: 'add'; context: Partial<Pick<Session, 'programId' | 'date'>> }; onSave: (input: CreateSessionInput) => Promise<void> }
  | { target: { mode: 'edit'; session: Session }; onSave: (input: SetSessionInput, id: Session['id']) => Promise<void> };

/** Narrows SessionModalProps to the edit branch so TypeScript correlates `target` and `onSave`. */
function isEditSessionModal(
  props: SessionModalProps,
): props is Extract<SessionModalProps, { target: { mode: 'edit' } }> {
  return props.target.mode === 'edit';
}

/** Supplies the add or edit session form and its save callback. */
export default function SessionModal(data: SessionModalProps) {
  const session = isEditSessionModal(data) ? data.target.session : undefined;

  return <Modal
    data={data}
    title={session ? 'Edit Session' : 'Add Session'}
    content={SessionContent}
    onSave={({ programId, description, ...fields }: CreateSessionInput) => (
      isEditSessionModal(data)
        ? data.onSave({
          ...fields,
          date: fields.date ?? data.target.session.date,
          startTime: fields.startTime ?? data.target.session.startTime,
          endTime: fields.endTime ?? data.target.session.endTime,
          description: description || null,
        }, data.target.session.id)
        : data.onSave({ ...fields, programId, description: description || null })
    )}
    successMessage={() => session ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Mounts the session draft when the scheduling choices are available. */
function SessionContent(props: ModalContentProps<SessionModalProps, CreateSessionInput>) {
  const references = useSessionSchedulingReferences();
  if (references.error) return <MessageOverlay inline messages={[{
    message: 'Could not load Sessions reference data.',
    action: { label: 'Retry', onClick: references.refetch },
  }]} />;
  if (!references.data) return <p role="status">Loading session options…</p>;

  return <SessionForm {...props} data={{ target: props.data.target, ...references.data }} />;
}

/** Displays the initialized session draft with its loaded choices. */
function SessionForm(props: ModalContentProps<Pick<SessionModalProps, 'target'> & SessionReferenceData, CreateSessionInput>) {
  const form = useSessionModal(props.data);
  const { programs, sessionTypes, target } = props.data;
  const isEdit = target.mode === 'edit';

  return <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
    {!isEdit && <FormField id="session-program" label="Program" error={form.errors.programId?.message}>
      <FloatingSelect id="session-program" value={form.draft.programId} onChange={form.selectProgramId}
        options={programs.map(({ id, title }) => ({ id, label: title }))} savedOption={undefined} />
    </FormField>}

    <FormField id="session-type" label="Type" error={form.errors.sessionType?.message}>
      <FloatingSelect id="session-type" value={form.draft.sessionType ?? ''}
        onChange={form.selectSessionType}
        options={sessionTypes.map(({ id, name }) => ({ id, label: name }))} savedOption={undefined} />
    </FormField>

    <FormField id="session-title" label="Title" error={form.errors.title?.message}>
      <input id="session-title" required maxLength={160}
        {...form.register('title')} />
    </FormField>

    <FormField id="session-date" label="Session Date" error={form.errors.date?.message}>
      <input id="session-date" type="date" required
        {...form.register('date')} />
    </FormField>

    <div className="form-pair">
      <FormField id="session-start-time" label="Start Time" error={form.errors.startTime?.message}>
        <input id="session-start-time" type="time" required
        {...form.register('startTime')} />
      </FormField>

      <FormField id="session-end-time" label="End Time" error={form.errors.endTime?.message}>
        <input id="session-end-time" type="time" required
        {...form.register('endTime')} />
      </FormField>
    </div>

    <FormField id="session-description" label="Description" error={form.errors.description?.message}>
      <textarea id="session-description" maxLength={5000}
        {...form.register('description')} />
    </FormField>
  </form>;
}
