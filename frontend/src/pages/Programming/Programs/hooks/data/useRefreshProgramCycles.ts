import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY } from './useProgramCycleAssignments';

/**
 * Reloads the cycle rows, enrollments, overview and attendance report shown on this page; other pages reload when opened.
 * @example await refreshProgramCycles() // after a program's cycles or enrollments are saved
 */
export default function useRefreshProgramCycles() {
  const queryClient = useQueryClient();

  return useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: ['programs', 'enrollments'] }),
      queryClient.invalidateQueries({ queryKey: ['programs', 'overview'] }),
      queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-attendance'] }),
    ]);
  }, [queryClient]);
}
