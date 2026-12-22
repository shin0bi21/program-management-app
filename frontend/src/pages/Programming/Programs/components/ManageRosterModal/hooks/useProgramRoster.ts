import { useQuery } from '@tanstack/react-query';
import { getProgramRosterYouth } from '../../../api/programCycleAssignments.api';
import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { getErrorMessage } from '../../../../../../http/errors';

/**
 * Loads selectable youth candidates for one mounted program-cycle roster.
 * @param assignment - Loaded program-cycle assignment being managed.
 * @example useProgramRoster(assignment).youth // eligible youth for the assignment
 */
export function useProgramRoster(assignment: ProgramCycleAssignment) {
  const { programId, cycleId } = assignment;
  const query = useQuery({
    queryKey: ['programs', 'roster-youth', programId, cycleId],
    queryFn: ({ signal }) => getProgramRosterYouth({ programId, cycleId }, { signal }),
  });

  return {
    youth: query.data ?? [],
    ready: query.data !== undefined,
    error: query.error ? getErrorMessage(query.error, 'Could not load youth') : null,
    refresh: async () => { await query.refetch({ throwOnError: true }); },
  };
}
