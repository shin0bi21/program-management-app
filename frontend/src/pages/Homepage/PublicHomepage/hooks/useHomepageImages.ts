import { useQuery } from '@tanstack/react-query';
import { getErrorMessage } from '../../../../http/errors';
import { getPublicHomepageImages } from '../api/publicHomepage.api';

/**
 * Loads the public carousel images, keeping the last successful list visible through refetch errors.
 * @example useHomepageImages() // { images: [], loading: true } until the first response arrives
 */
export function useHomepageImages() {
  const query = useQuery({
    queryKey: ['homepage', 'public', 'images'],
    queryFn: ({ signal }) => getPublicHomepageImages({ signal }),
  });

  return {
    images: query.data?.images ?? [],
    loading: query.isFetching && !query.data,
    error: query.error && !query.data ? getErrorMessage(query.error) : null,
    refresh: async () => { await query.refetch(); },
  };
}
