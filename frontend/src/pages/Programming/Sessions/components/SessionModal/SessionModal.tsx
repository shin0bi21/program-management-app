import type { SessionReferenceData } from '../../../../../../../backend/src/features/programming/sessions/contracts/session.schemas';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal from '../../../../../common/components/Modal/Modal';
import useSessionModal, { type UseSessionModalOptions } from './hooks/useSessionModal';

interface SessionModalProps extends UseSessionModalOptions {
  sessionTypes: SessionReferenceData['sessionTypes'];
  onClose: () => void;
}

/**
 * Adds or edits a session; program selection and its schedule defaults are available when adding.
 * @param props - Active add/edit target, page references, and save/close callbacks.
 * @example <SessionModal target={{ mode: 'add', context: {} }} programs={programs} sessionTypes={types} onSave={save} onClose={close} />
 */
export default function SessionModal(props: SessionModalProps) {
  const form = useSessionModal(props);
  const isEdit = props.target.mode === 'edit';

  return <Modal
    isOpen
    onClose={props.onClose}
    title={isEdit ? 'Edit Session' : 'Add Session'}
    formId="session-form"
    save={form.save}
    statusMessages={form.statusMessages}
    action={form.action}
  >
    <form id="session-form" onSubmit={form.submit}>

      {!isEdit && <FormField id="session-program" label="Program" error={form.errors.programId?.message}>
        <FloatingSelect id="session-program" value={form.draft.programId} onChange={form.selectProgramId}
          options={props.programs.map(({ id, title }) => ({ id, label: title }))} />
      </FormField>}

      <FormField id="session-type" label="Type" error={form.errors.sessionType?.message}>
        <FloatingSelect id="session-type" value={form.draft.sessionType ?? ''}
          onChange={form.selectSessionType}
          options={props.sessionTypes.map(({ id, name }) => ({ id, label: name }))} />
      </FormField>

      <FormField id="session-title" label="Title" error={form.errors.title?.message}>
        <input id="session-title" required maxLength={160}
          {...form.register('title')} />
      </FormField>

      <FormField id="session-date" label="Session Date" error={form.errors.date?.message}>
        <input id="session-date" type="date" required
          {...form.register('date')} />
      </FormField>

      <div className="form-row session-time-row">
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
    </form>
  </Modal>;
}
