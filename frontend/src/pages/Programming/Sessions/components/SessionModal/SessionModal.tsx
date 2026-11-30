import type { ReactElement } from 'react';
import type { SessionType } from '../../types';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal from '../../../../../common/components/Modal/Modal';
import ModalFormFooter from '../../../../../common/components/Modal/components/ModalFormFooter';
import useSessionModal, { type SessionModalOptions } from './hooks/useSessionModal';

export interface SessionModalProps extends SessionModalOptions {
  sessionTypes: SessionType[];
  onClose: () => void;
}

/**
 * Adds or edits a session; program selection and its schedule defaults are available when adding.
 * @param props - Active add/edit target, page references, and save/close callbacks.
 * @example <SessionModal target={{ mode: 'add', context: {} }} programs={programs} sessionTypes={types} onSave={save} onClose={close} />
 */
export default function SessionModal({ onClose, sessionTypes, ...options }: SessionModalProps): ReactElement {
  const workflow = useSessionModal(options);
  const isEdit = options.target.mode === 'edit';

  return <Modal isOpen onClose={onClose} title={isEdit ? 'Edit Session' : 'Add Session'} status={workflow.submitStatus}
    statusMessages={workflow.statusMessages}
    footer={<ModalFormFooter formId="session-form"
      submitStatus={workflow.submitStatus} submitDisabled={!workflow.draft.sessionType || (!isEdit && !workflow.program)} onClose={onClose} />}>
    <form id="session-form" onSubmit={workflow.submit}>
      {!isEdit && <FormField id="session-program" label="Program">
        <FloatingSelect id="session-program" value={workflow.draft.programId} onChange={workflow.selectProgram}
          disabled={workflow.isFormLocked} options={options.programs.map(({ id, title }) => ({ id, label: title }))} />
      </FormField>}
      <FormField id="session-type" label="Type">
        <FloatingSelect id="session-type" value={workflow.draft.sessionType}
          onChange={value => workflow.setValue('sessionType', sessionTypes.find(type => type.id === value)?.id ?? '')}
          disabled={workflow.isFormLocked}
          options={sessionTypes.map(({ id, name }) => ({ id, label: name }))} />
      </FormField>
      <FormField id="session-title" label="Title">
        <input id="session-title" required maxLength={160}
          disabled={workflow.isFormLocked} {...workflow.register('title')} />
      </FormField>
      <FormField id="session-date" label="Session Date">
        <input id="session-date" type="date" required
          disabled={workflow.isFormLocked} {...workflow.register('date')} />
      </FormField>
      <div className="form-row session-time-row">
        <FormField id="session-start-time" label="Start Time">
          <input id="session-start-time" type="time" required
          disabled={workflow.isFormLocked} {...workflow.register('startTime')} />
        </FormField>
        <FormField id="session-end-time" label="End Time">
          <input id="session-end-time" type="time" required
          disabled={workflow.isFormLocked} {...workflow.register('endTime')} />
        </FormField>
      </div>
      <FormField id="session-description" label="Description">
        <textarea id="session-description" maxLength={5000}
          disabled={workflow.isFormLocked} {...workflow.register('description')} />
      </FormField>
    </form>
  </Modal>;
}
