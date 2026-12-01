import type { ProgramReference } from '../../../common/features/referenceData/api/referenceData.api';
import type { ReferenceDataQuery } from '../../../common/features/referenceData/hooks/useReferenceData';
import type { UseQueryResult } from '@tanstack/react-query';

export interface AccountPageData {
  name: string;
  email: string;
  role: string;
  programData: ReferenceDataQuery<ProgramReference[]> & Pick<UseQueryResult<ProgramReference[]>, 'refetch'>;
}
