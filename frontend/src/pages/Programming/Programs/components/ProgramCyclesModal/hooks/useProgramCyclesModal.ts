import { useController, useForm } from 'react-hook-form';

import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { Program } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

export interface UseProgramCyclesModalOptions {
  program: Pick<Program, 'id'>;
  assignments: ProgramCycleAssignment[];
}

/**
 * Edits assigned cycles for one mounted program draft and hands the selection to the owner's save.
 * @param options - Program and loaded assignments.
 * @example useProgramCyclesModal({ program, assignments }) // draft.cycleIds starts with the program's cycles
 */
export default function useProgramCyclesModal({ program, assignments }: UseProgramCyclesModalOptions) {
  const form = useForm({
    defaultValues: {
      cycleIds: assignments
        .filter(assignment => assignment.programId === program.id)
        .map(assignment => assignment.cycleId),
    },
  });
  const { field: cycleIdsField } = useController({ control: form.control, name: 'cycleIds' });

  return {
    draft: form.watch(),
    selectCycleIds: cycleIdsField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
