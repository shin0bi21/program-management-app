import { useController, useForm } from 'react-hook-form';

import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { useProgramEnrollments } from './useProgramEnrollments';

export interface UseManageEnrollmentsModalOptions {
  assignment: ProgramCycleAssignment;
  enrollments: Pick<ReturnType<typeof useProgramEnrollments>, 'youth'>;
}

/**
 * Owns a loaded enrollment draft and hands the complete selection to the owner's save on form submission.
 * @param options - Assignment and loaded youth.
 * @example useManageEnrollmentsModal({ assignment, enrollments }) // draft.youthIds starts with the enrolled youth
 */
export default function useManageEnrollmentsModal({ assignment, enrollments }: UseManageEnrollmentsModalOptions) {
  const form = useForm({
    defaultValues: { youthIds: enrollments.youth.filter(profile => profile.programCycles.some(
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
