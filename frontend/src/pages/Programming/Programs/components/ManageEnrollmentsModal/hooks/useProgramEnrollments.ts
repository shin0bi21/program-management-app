import { useQuery } from '@tanstack/react-query';
import { getProgramEnrollmentYouth } from '../../../api/programCycleAssignments.api';
import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { getErrorMessage } from '../../../../../../http/errors';

/**
 * Loads the youth who can be, or already are, enrolled in one program cycle.
 * @param assignment - Loaded program-cycle assignment being managed.
 * @example useProgramEnrollments(assignment).youth // eligible youth for the assignment
 */
export function useProgramEnrollments(assignment: ProgramCycleAssignment) {
  const { programId, cycleId } = assignment;
  const query = useQuery({
    queryKey: ['programs', 'enrollments', programId, cycleId],
    queryFn: ({ signal }) => getProgramEnrollmentYouth({ programId, cycleId }, { signal }),
  });

  return {
    youth: query.data ?? [],
    ready: query.data !== undefined,
    error: query.error ? getErrorMessage(query.error, 'Could not load youth') : null,
    refresh: async () => { await query.refetch({ throwOnError: true }); },
  };
}
