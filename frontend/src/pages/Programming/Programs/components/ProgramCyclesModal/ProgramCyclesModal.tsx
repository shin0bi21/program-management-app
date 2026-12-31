import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import Button from '../../../../../common/components/Button/Button';
import Checklist from '../../../../../common/components/Checklist/Checklist';
import LoadingSpinner from '../../../../../common/components/LoadingSpinner/LoadingSpinner';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import { useCycleReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getErrorMessage } from '../../../../../http/errors';
import { useProgramCycleAssignments } from '../../hooks/data/useProgramCycleAssignments';
import { setProgramCycles } from '../../api/programs.api';
import useProgramCyclesModal, { type UseProgramCyclesModalOptions } from './hooks/useProgramCyclesModal';

export interface ProgramCyclesModalProps {
  program: Program;
  onSaved: () => Promise<void>;
}

interface CycleSelection {
  cycleIds: CycleReference['id'][];
}

/**
 * Edits the cycles assigned to a program and saves them.
 * @param data - Program to edit and a callback that finishes once the page has the saved cycles.
 * @example openModal(ProgramCyclesModal, { program, onSaved: refreshProgramCycles })
 */
export default function ProgramCyclesModal(data: ProgramCyclesModalProps) {
  return <Modal
    data={data}
    title={({ program }: ProgramCyclesModalProps) => `Assigned Cycles — ${program.title}`}
    content={ProgramCyclesContent}
    onSave={async ({ cycleIds }: CycleSelection, { program, onSaved }) => {
      await setProgramCycles(program.id, cycleIds);
      await onSaved();
    }}
  />;
}

/** Loads the assigned rows and selectable cycles for an open editor. */
function ProgramCyclesContent({ data, formId, formRef, onSave }: ModalContentProps<ProgramCyclesModalProps, CycleSelection>) {
  const assignments = useProgramCycleAssignments();
  const cycles = useCycleReferences();

  if (!assignments.ready) {
    return assignments.error
      ? <div role="alert">{assignments.error} <Button onClick={assignments.refresh}>Retry assignments</Button></div>
      : <LoadingSpinner label="Loading assigned cycles…" />;
  }

  return <ProgramCyclesForm formId={formId} formRef={formRef} program={data.program} assignments={assignments.assignments} cycles={cycles} onSave={onSave} />;
}

/** Initializes the cycle selection from the loaded assignment rows. */
function ProgramCyclesForm(props: UseProgramCyclesModalOptions & {
  cycles: ReturnType<typeof useCycleReferences>;
} & Pick<ModalContentProps<ProgramCyclesModalProps, CycleSelection>, 'formId' | 'formRef' | 'onSave'>) {
  const form = useProgramCyclesModal(props);
  const { data = [], isLoading, error, refetch } = props.cycles;
  const savedCycles = props.assignments.filter(assignment => assignment.programId === props.program.id);

  return <form id={props.formId} ref={isLoading || error ? undefined : props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
    <fieldset className="form-field-group">
      <legend>Assigned cycles</legend>
      <Checklist
        variant="form"
        ariaLabel="Assigned cycles"
        options={data.map(({ id, title }) => ({ id, label: title }))}
        savedOptions={savedCycles.map(({ cycleId, cycle }) => ({ id: cycleId, label: cycle }))}
        selectedIds={form.draft.cycleIds}
        onChange={form.selectCycleIds}
        loading={isLoading}
        error={error && <>{getErrorMessage(error, 'Could not load cycles')} <Button onClick={() => refetch()}>Retry cycles</Button></>}
        emptyMessage="No cycles are available to assign."
      />
    </fieldset>
  </form>;
}
