import { useQuery } from '@tanstack/react-query';
import { getErrorMessage } from '../../../../http/errors';
import { getPublicHomepageTeam } from '../api/publicHomepage.api';

/**
 * Loads the public staff profiles, keeping the last successful list visible through refetch errors.
 * @example useHomepageTeam() // { members: [], loading: true } until the first response arrives
 */
export function useHomepageTeam() {
  const query = useQuery({
    queryKey: ['homepage', 'public', 'team'],
    queryFn: ({ signal }) => getPublicHomepageTeam({ signal }),
  });

  return {
    members: query.data?.members ?? [],
    loading: query.isFetching && !query.data,
    error: query.error && !query.data ? getErrorMessage(query.error) : null,
    refresh: async () => { await query.refetch(); },
  };
}
