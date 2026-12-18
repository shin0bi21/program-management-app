import type { Program } from '../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import Checklist from '../../../../../common/components/Checklist/Checklist';
import FormFieldGroup from '../../../../../common/components/FormField/FormFieldGroup';
import Button from '../../../../../common/components/Button/Button';
import Modal from '../../../../../common/components/Modal/Modal';
import type { CycleReference } from '../../../../../../../backend/src/features/referenceData/contracts/referenceData.schemas';
import useProgramCyclesModal, { type UseProgramCyclesModalOptions } from './hooks/useProgramCyclesModal';

interface ProgramCyclesModalProps extends UseProgramCyclesModalOptions {
  program: Program;
  assignmentsReady: boolean;
  assignmentsError: string;
  onRetryAssignments: () => void;
  cycles: CycleReference[];
  cyclesLoading: boolean;
  cyclesError: string;
  onRetryCycles: () => void;
  onClose: () => void;
}

/**
 * Edits a program's assigned cycles once assignments are ready.
 * Callers mount this modal only while open (e.g. `{program && <ProgramCyclesModal key={program.id} ... />}`).
 * @param props - Saved program, assignment rows and choices, load recovery, and save/close actions.
 * @example <ProgramCyclesModal {...loadedProgramProps} />
 */
export default function ProgramCyclesModal(props: ProgramCyclesModalProps) {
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
function ProgramCyclesForm(props: ProgramCyclesModalProps) {
  const form = useProgramCyclesModal(props);

  return <Modal
    isOpen
    title={`Assigned Cycles — ${props.program.title}`}
    onClose={props.onClose}
    formId="program-cycles-form"
    save={form.save}
    statusMessages={form.statusMessages}
  >
    <form id="program-cycles-form" onSubmit={form.submit}>
      <FormFieldGroup label="Assigned cycles">
        <Checklist
          variant="form"
          ariaLabel="Assigned cycles"
          options={props.cycles.map(({ id, title }) => ({ id, label: title }))}
          value={form.draft.cycleIds}
          onChange={form.selectCycleIds}
          loading={props.cyclesLoading}
          error={props.cyclesError && <>{props.cyclesError} <Button onClick={props.onRetryCycles}>Retry cycles</Button></>}
          emptyMessage="No cycles are available to assign."
        />
      </FormFieldGroup>
    </form>
  </Modal>;
}
