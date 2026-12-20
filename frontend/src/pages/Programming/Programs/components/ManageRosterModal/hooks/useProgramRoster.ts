import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getProgramRosterYouth } from '../../../api/programCycleAssignments.api';
import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { getErrorMessage } from '../../../../../../http/errors';

/**
 * Loads selectable youth for one mounted roster and filters by its applied search.
 * @param assignment - Loaded program-cycle assignment being managed.
 * Searching filters only the visible choices; it never changes the roster draft.
 * @example useProgramRoster(assignment).visibleYouth // an applied search of 'central' keeps youth at Central School
 */
export function useProgramRoster(assignment: ProgramCycleAssignment) {
  const [appliedSearch, setAppliedSearch] = useState('');
  const { programId, cycleId } = assignment;
  const query = useQuery({
    queryKey: ['programs', 'roster-youth', programId, cycleId],
    queryFn: ({ signal }) => getProgramRosterYouth({ programId, cycleId }, { signal }),
  });
  const youth = query.data ?? [];
  const search = appliedSearch.toLowerCase();

  return {
    youth,
    visibleYouth: youth.filter(profile => !search
      || `${profile.firstName} ${profile.lastName}`.toLowerCase().includes(search)
      || profile.schoolName?.toLowerCase().includes(search)),
    ready: query.data !== undefined,
    appliedSearch,
    setAppliedSearch,
    error: query.error ? getErrorMessage(query.error, 'Could not load youth') : null,
    refresh: async () => { await query.refetch({ throwOnError: true }); },
  };
}
