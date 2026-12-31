import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getProgramCycleAssignments } from '../../api/programCycleAssignments.api';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { getErrorMessage } from '../../../../../http/errors';

export const PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY = ['programs', 'cycle-assignments'] as const;
const noAssignments: ProgramCycleAssignment[] = [];

/**
 * Loads the cycle assignments of every accessible program, shared by the table's statuses and the cycles editor.
 * @example useProgramCycleAssignments().assignments
 */
export function useProgramCycleAssignments() {
  const query = useQuery({
    queryKey: PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY,
    queryFn: ({ signal }) => getProgramCycleAssignments({ signal }),
  });

  const { refetch } = query;
  const refresh = useCallback(async () => { await refetch(); }, [refetch]);

  return {
    assignments: query.data ?? noAssignments,
    loading: query.isLoading,
    ready: query.data !== undefined,
    error: query.error ? getErrorMessage(query.error, 'Could not load program cycles') : '',
    refresh,
  };
}
