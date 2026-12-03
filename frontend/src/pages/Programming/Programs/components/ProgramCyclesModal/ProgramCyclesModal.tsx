import type { ReactElement } from 'react';
import type { Program, ProgramCycleAssignment } from '../../types';
import Checklist from '../../../../../common/components/Checklist/Checklist';
import FormFieldGroup from '../../../../../common/components/FormField/FormFieldGroup';
import Button from '../../../../../common/components/Button/Button';
import Modal from '../../../../../common/components/Modal/Modal';
import type { CycleReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import useProgramCyclesModal from './hooks/useProgramCyclesModal';

interface ProgramCyclesModalProps {
  program: Program;
  assignments: ProgramCycleAssignment[];
  assignmentsReady: boolean;
  assignmentsError: string;
  onRetryAssignments: () => void;
  cycles: CycleReference[];
  cyclesLoading: boolean;
  cyclesError: string;
  onRetryCycles: () => void;
  onSave: (cycleIds: CycleReference['id'][]) => Promise<void>;
  onClose: () => void;
}

/**
 * Edits a program's assigned cycles once assignments are ready.
 * Callers mount this modal only while open (e.g. `{program && <ProgramCyclesModal key={program.id} ... />}`).
 * @param props - Saved program, assignment rows and choices, load recovery, and save/close actions.
 * @example <ProgramCyclesModal {...loadedProgramProps} />
 */
export default function ProgramCyclesModal(props: ProgramCyclesModalProps): ReactElement {
  if (!props.assignmentsReady) {
    return <Modal isOpen title={`Assigned Cycles — ${props.program.title}`} onClose={props.onClose}>
      {props.assignmentsError
        ? <div role="alert">{props.assignmentsError} <Button onClick={props.onRetryAssignments}>Retry assignments</Button></div>
        : <p role="status">Loading assigned cycles...</p>}
    </Modal>;
  }

  return <ProgramCyclesForm {...props} />;
}

/** Owns one program's assigned-cycle draft once assignments have loaded. @example <ProgramCyclesForm {...props} /> */
function ProgramCyclesForm({
  program,
  assignments,
  cycles,
  cyclesLoading,
  cyclesError,
  onRetryCycles,
  onSave,
  onClose,
}: ProgramCyclesModalProps): ReactElement {
  const workflow = useProgramCyclesModal({
    programId: program.id,
    assignments,
    cyclesReady: !cyclesLoading && !cyclesError,
    onSave,
  });

  return <Modal
    isOpen
    title={`Assigned Cycles — ${program.title}`}
    onClose={onClose}
    formId="program-cycles-form"
    submitDisabled={!workflow.ready}
    status={workflow.submitStatus}
    statusMessages={workflow.statusMessages}
  >
    <form id="program-cycles-form" onSubmit={workflow.submit} aria-busy={cyclesLoading || workflow.isFormLocked}>
      {cyclesError && <div role="alert">{cyclesError} <Button onClick={onRetryCycles}>Retry cycles</Button></div>}
      {cyclesLoading && <p role="status">Loading cycles...</p>}
      <FormFieldGroup label="Assigned cycles">
        <Checklist
          variant="form"
          ariaLabel="Assigned cycles"
          options={cycles.map(({ id, title }) => ({ id, label: title }))}
          value={workflow.selectedCycleIds}
          onToggle={workflow.toggleCycle}
          disabled={!workflow.ready || workflow.isFormLocked}
        />
      </FormFieldGroup>
      {!cyclesLoading && !cyclesError && cycles.length === 0 && <p>No cycles yet. Add a cycle from Manage Cycles first.</p>}
    </form>
  </Modal>;
}
