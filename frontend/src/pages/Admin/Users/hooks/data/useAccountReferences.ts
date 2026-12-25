import { useQuery } from '@tanstack/react-query';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getAccountReferenceData } from '../../api/accounts.api';

/**
 * Supplies account role and status options served by the backend.
 * @example const { data } = useAccountReferences(); // { roles, statuses }
 */
export default function useAccountReferences() {
  return useQuery({
    queryKey: referenceDataKeys.accounts,
    queryFn: ({ signal }) => getAccountReferenceData({ signal }),
  });
}
