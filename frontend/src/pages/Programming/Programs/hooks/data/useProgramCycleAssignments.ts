import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getProgramCycleAssignments } from '../../api/programCycleAssignments.api';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import { getErrorMessage } from '../../../../../http/errors';

export const PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY = ['programs', 'cycle-assignments'] as const;
const noAssignments: ProgramCycleAssignment[] = [];

/**
 * Loads program-cycle summary rows for the table's statuses or one program's overview.
 * @param programId - Selected program ID; omission requests the accessible collection for table statuses.
 * @param enabled - Whether the consuming view has its required selection and should request data.
 * @example useProgramCycleAssignments('program-1', true).assignments
 */
export function useProgramCycleAssignments(
  programId: Program['id'] | undefined,
  enabled: boolean,
) {
  const query = useQuery({
    queryKey: [...PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY, { programId }],
    queryFn: ({ signal }) => getProgramCycleAssignments(programId, { signal }),
    enabled,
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
