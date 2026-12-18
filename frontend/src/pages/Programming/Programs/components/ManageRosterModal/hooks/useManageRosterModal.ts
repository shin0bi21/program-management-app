import { useController, useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';

import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/contracts/programCycle.schemas';
import type { useProgramRoster } from './useProgramRoster';

export interface UseManageRosterModalOptions {
  assignment: ProgramCycleAssignment;
  roster: Pick<ReturnType<typeof useProgramRoster>, 'youth'>;
  onSave: (youthIds: string[]) => Promise<void>;
}

/**
 * Owns a loaded roster draft and hands the complete selection to the owner's save on form submission.
 * @param options - Assignment, loaded roster candidates, and the owner's save.
 * @example useManageRosterModal({ assignment, roster, onSave }) // draft.youthIds starts with the enrolled youth
 */
export default function useManageRosterModal({ assignment, roster, onSave }: UseManageRosterModalOptions) {
  const form = useForm({
    defaultValues: { youthIds: roster.youth.filter(profile => profile.programCycles.some(
      enrollment => enrollment.programId === assignment.programId && enrollment.cycleId === assignment.cycleId && enrollment.withdrawnOn === null,
    )).map(profile => profile.id) },
  });
  const save = useMutation({ mutationFn: ({ youthIds }: { youthIds: string[] }) => onSave(youthIds) });
  const { field: youthIdsField } = useController({ control: form.control, name: 'youthIds' });

  return {
    draft: form.watch(),
    save,
    statusMessages: {
      pending: 'Saving roster...',
      success: 'Roster saved.',
      error: 'Could not save roster',
    },
    selectYouthIds: youthIdsField.onChange,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
