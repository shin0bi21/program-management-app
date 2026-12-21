import { useController, useForm } from 'react-hook-form';

import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { useProgramRoster } from './useProgramRoster';

export interface UseManageRosterModalOptions {
  assignment: ProgramCycleAssignment;
  roster: Pick<ReturnType<typeof useProgramRoster>, 'youth'>;
}

/**
 * Owns a loaded roster draft and hands the complete selection to the owner's save on form submission.
 * @param options - Assignment and loaded roster candidates.
 * @example useManageRosterModal({ assignment, roster }) // draft.youthIds starts with the enrolled youth
 */
export default function useManageRosterModal({ assignment, roster }: UseManageRosterModalOptions) {
  const form = useForm({
    defaultValues: { youthIds: roster.youth.filter(profile => profile.programCycles.some(
      enrollment => enrollment.programId === assignment.programId && enrollment.cycleId === assignment.cycleId && enrollment.withdrawnOn === null,
    )).map(profile => profile.id) },
  });
  const { field: youthIdsField } = useController({ control: form.control, name: 'youthIds' });

  return {
    draft: form.watch(),
    selectYouthIds: youthIdsField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
