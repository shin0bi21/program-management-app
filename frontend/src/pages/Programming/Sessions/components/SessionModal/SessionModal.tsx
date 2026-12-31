import type { Session, SessionReferenceData, SetSessionInput } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import LoadingSpinner from '../../../../../common/components/LoadingSpinner/LoadingSpinner';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import { useSessionSchedulingReferences } from '../../hooks/data/useSessionReferenceData';
import { setSession } from '../../api/sessions.api';
import useSessionModal, { type UseSessionModalOptions } from './hooks/useSessionModal';

export interface SessionModalProps extends Pick<UseSessionModalOptions, 'session' | 'context'> {
  onSaved: (session: Session) => void;
}

/**
 * Adds or edits a session and saves it.
 * @param data - Session to edit, or starting values for a new one, and a callback that receives the saved session.
 * @example openModal(SessionModal, { session, onSaved })
 */
export default function SessionModal(data: SessionModalProps) {
  return <Modal
    data={data}
    title={data.session ? 'Edit Session' : 'Add Session'}
    content={SessionContent}
    onSave={async (input: SetSessionInput) => data.onSaved(
      await setSession({ ...input, description: input.description || null }, data.session?.id),
    )}
    successMessage={() => data.session ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Mounts the session draft when the scheduling choices are available. */
function SessionContent(props: ModalContentProps<SessionModalProps, SetSessionInput>) {
  const references = useSessionSchedulingReferences();
  if (references.error) return <MessageOverlay inline messages={[{
    message: 'Could not load Sessions reference data.',
    action: { label: 'Retry', onClick: references.refetch },
  }]} />;
  if (!references.data) return <LoadingSpinner label="Loading session options…" />;

  return <SessionForm {...props} data={{ session: props.data.session, context: props.data.context, ...references.data }} />;
}

/** Displays the initialized session draft with its loaded choices. */
function SessionForm(props: ModalContentProps<UseSessionModalOptions & SessionReferenceData, SetSessionInput>) {
  const form = useSessionModal(props.data);
  const { session, programs, sessionTypes } = props.data;

  return <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
    {!session && <FormField id="session-program" label="Program" error={form.errors.programId?.message}>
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
