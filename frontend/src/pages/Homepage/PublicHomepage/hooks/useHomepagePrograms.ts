import { useQuery } from '@tanstack/react-query';
import { getErrorMessage } from '../../../../http/errors';
import { getPublicHomepagePrograms } from '../api/publicHomepage.api';

/**
 * Loads the public program summaries, keeping the last successful list visible through refetch errors.
 * @example useHomepagePrograms() // { programs: [], loading: true } until the first response arrives
 */
export function useHomepagePrograms() {
  const query = useQuery({
    queryKey: ['homepage', 'public', 'programs'],
    queryFn: ({ signal }) => getPublicHomepagePrograms({ signal }),
  });

  return {
    programs: query.data?.programs ?? [],
    loading: query.isFetching && !query.data,
    error: query.error && !query.data ? getErrorMessage(query.error) : null,
    refresh: async () => { await query.refetch(); },
  };
}
