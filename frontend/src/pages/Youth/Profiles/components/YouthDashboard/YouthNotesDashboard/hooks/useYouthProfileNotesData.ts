import { useQuery } from '@tanstack/react-query';
import { getYouthProfileNotes } from '../../../../api/youth.api';
import useProfileNoteCategories from '../../../ProfileNotes/useProfileNoteCategories';
import { profileNotesQueryKey } from '../../../ProfileNotes/useProfileNotes';

/**
 * Loads the selected youth's profile notes and the categories the card counts them by.
 * @param youthId - Selected youth ID; null disables the request.
 * @example useYouthProfileNotesData('youth-1') // notes and request feedback for youth-1
 */
export default function useYouthProfileNotesData(youthId: string | null) {
  const query = useQuery({
    queryKey: profileNotesQueryKey(youthId),
    queryFn: ({ signal }) => {
      if (!youthId) throw new Error('A selected youth profile is required to load profile notes');
      return getYouthProfileNotes(youthId, { signal });
    },
    enabled: youthId !== null,
  });
  const categoriesQuery = useProfileNoteCategories({ enabled: youthId !== null });

  return {
    notes: query.data,
    categories: categoriesQuery.data?.categories,
    loading: query.isLoading || categoriesQuery.isLoading,
    error: query.error ?? categoriesQuery.error,
    retry: () => {
      if (query.error) void query.refetch();
      if (categoriesQuery.error) void categoriesQuery.refetch();
    },
  };
}
