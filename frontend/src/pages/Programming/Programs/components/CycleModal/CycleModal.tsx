import type { ReactElement } from 'react';
import Checklist from '../../../../../common/components/Checklist/Checklist';
import Button from '../../../../../common/components/Button/Button';
import type { ProgramReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import FormField from '../../../../../common/components/FormField/FormField';
import FormFieldGroup from '../../../../../common/components/FormField/FormFieldGroup';
import Modal from '../../../../../common/components/Modal/Modal';
import useCycleModal, { type UseCycleModalOptions } from './hooks/useCycleModal';

interface CycleModalProps extends UseCycleModalOptions {
  programs: ProgramReference[];
  assignmentsReady: boolean;
  assignmentsError: string;
  onRetryAssignments: () => void;
  programsError: string;
  onRetryPrograms: () => void;
  onClose: () => void;
}

/**
 * Displays a cycle editor once assignment data is ready so its draft initializes from loaded rows.
 * Callers mount this modal only while open (e.g. `{target && <CycleModal key={targetKey} ... />}`).
 * @param props - Active add/edit target, program choices, readiness/retry handlers, and save/close actions.
 * @example <CycleModal target={{ mode: 'add' }} programs={programs} {...actions} />
 */
export default function CycleModal(props: CycleModalProps): ReactElement {
  if (!props.assignmentsReady) {
    return <Modal isOpen title={props.target.mode === 'edit' ? 'Edit Cycle' : 'Add Cycle'} onClose={props.onClose}>
      {props.assignmentsError
        ? <div role="alert">{props.assignmentsError} <Button onClick={props.onRetryAssignments}>Retry assignments</Button></div>
        : <p role="status">Loading assigned programs...</p>}
    </Modal>;
  }

  return <CycleForm {...props} />;
}

/** Owns one cycle's fields and assignment choices once assignments have loaded. @example <CycleForm {...props} /> */
function CycleForm({
  target,
  programs,
  assignments,
  programsReady,
  programsError,
  onRetryPrograms,
  onClose,
  onSave,
}: CycleModalProps): ReactElement {
  const workflow = useCycleModal({ target, assignments, programsReady, onSave });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={target.mode === 'edit' ? 'Edit Cycle' : 'Add Cycle'}
      formId="cycle-form"
      submitDisabled={!workflow.assignmentsReady}
      status={workflow.submitStatus}
      statusMessages={workflow.statusMessages}
    >
      <form
        id="cycle-form"
        aria-busy={workflow.isFormLocked}
        onSubmit={workflow.submit}
      >
        <FormField id="cycle-title" label="Cycle Title">
          <input id="cycle-title" {...workflow.register('title')} required maxLength={120} placeholder="Fall 2026" disabled={workflow.isFormLocked} />
        </FormField>
        <div className="form-row">
          <FormField id="cycle-start" label="Starts on">
            <input id="cycle-start" {...workflow.register('startsOn')} type="date" required disabled={workflow.isFormLocked} />
          </FormField>
          <FormField id="cycle-end" label="Ends on">
            <input id="cycle-end" {...workflow.register('endsOn')} type="date" required disabled={workflow.isFormLocked} />
          </FormField>
        </div>
        {programsError && <div role="alert">{programsError} <Button onClick={onRetryPrograms}>Retry programs</Button></div>}
        {!workflow.assignmentsReady && !programsError && <p role="status">Loading programs...</p>}
        <FormFieldGroup label="Assigned programs">
          <Checklist
            variant="form"
            ariaLabel="Assigned programs"
            options={programs.map(({ id, title }) => ({ id, label: title }))}
            value={workflow.selectedProgramIds}
            onToggle={workflow.toggleProgram}
            disabled={workflow.isFormLocked || !workflow.assignmentsReady}
          />
          {programs.length === 0 && <p>No programs yet.</p>}
        </FormFieldGroup>
      </form>
    </Modal>
  );
}
