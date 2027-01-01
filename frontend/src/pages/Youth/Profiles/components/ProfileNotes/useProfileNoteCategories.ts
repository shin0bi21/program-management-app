import { useQuery } from '@tanstack/react-query';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getYouthProfileNoteReferenceData } from '../../api/youth.api';

/**
 * Supplies the profile note categories in display order.
 * @param options.enabled - Whether to load the categories now; the dashboard waits for a selected youth.
 * @example useProfileNoteCategories().data?.categories // General, Health, Preference
 */
export default function useProfileNoteCategories({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: referenceDataKeys.youthProfileNoteCategories,
    queryFn: ({ signal }) => getYouthProfileNoteReferenceData({ signal }),
    enabled,
  });
}
