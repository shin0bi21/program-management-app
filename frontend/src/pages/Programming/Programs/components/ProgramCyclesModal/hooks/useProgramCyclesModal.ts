import { useController, useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';

import type { CycleReference } from '../../../../../../../../backend/src/features/referenceData/contracts/referenceData.schemas';
import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/contracts/programCycle.schemas';
import type { Program } from '../../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';

export interface UseProgramCyclesModalOptions {
  program: Pick<Program, 'id'>;
  assignments: ProgramCycleAssignment[];
  onSave: (cycleIds: CycleReference['id'][]) => Promise<void>;
}

/**
 * Edits assigned cycles for one mounted program draft and hands the selection to the owner's save.
 * @param options - Program, loaded assignments, and save callback.
 * @example useProgramCyclesModal({ program, assignments, onSave }) // draft.cycleIds starts with the program's cycles
 */
export default function useProgramCyclesModal({ program, assignments, onSave }: UseProgramCyclesModalOptions) {
  const form = useForm({
    defaultValues: {
      cycleIds: assignments
        .filter(assignment => assignment.programId === program.id)
        .map(assignment => assignment.cycleId),
    },
  });
  const save = useMutation({ mutationFn: ({ cycleIds }: { cycleIds: CycleReference['id'][] }) => onSave(cycleIds) });
  const { field: cycleIdsField } = useController({ control: form.control, name: 'cycleIds' });

  return {
    draft: form.watch(),
    save,
    statusMessages: {
      pending: 'Saving assigned cycles...',
      success: 'Assigned cycles saved.',
      error: 'Could not save assigned cycles',
    },
    selectCycleIds: cycleIdsField.onChange,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
