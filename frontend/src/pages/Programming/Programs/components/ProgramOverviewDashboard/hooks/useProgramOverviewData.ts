import { useQuery } from '@tanstack/react-query';
import type { Program } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import { getProgramOverview } from '../api/programOverview.api';

/**
 * Loads the overview of the selected youth program.
 * @param programId - Selected youth program; null disables the request.
 * @example useProgramOverviewData('program-1').data?.currentCycle
 */
export default function useProgramOverviewData(programId: Program['id'] | null) {
  return useQuery({
    queryKey: ['programs', 'overview', programId],
    queryFn: ({ signal }) => getProgramOverview(programId!, { signal }),
    enabled: programId !== null,
  });
}
