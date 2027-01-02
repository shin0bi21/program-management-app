import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { RequestOptions } from '../../../../../../http/client';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';

interface SessionDashboardItem {
  id: string;
}

interface SessionDashboardItemsOptions<TItem extends SessionDashboardItem, TInput = never> {
  queryKey: readonly unknown[];
  resourceKey: string;
  session: Session | null;
  load: (sessionId: string, opts?: RequestOptions) => Promise<TItem[]>;
  saveItem: (sessionId: string, input: TInput, editItem: TItem | null) => Promise<unknown>;
  deleteItem: (sessionId: string, itemId: string) => Promise<unknown>;
}

/**
 * Loads the selected session's dashboard items and reloads them after a save or delete.
 * @param options - Page query prefix, list name, selected session, and the list's API requests.
 * @example useSessionDashboardItems({ queryKey: ['sessions'], resourceKey: 'notes', ... })
 */
export default function useSessionDashboardItems<TItem extends SessionDashboardItem, TInput = never>({
  queryKey,
  resourceKey,
  session,
  load,
  saveItem,
  deleteItem,
}: SessionDashboardItemsOptions<TItem, TInput>) {
  const client = useQueryClient();
  const itemQueryKey = [...queryKey, session?.id, resourceKey];
  const query = useQuery({
    queryKey: itemQueryKey,
    queryFn: ({ signal }) => load(session!.id, { signal }),
    enabled: session !== null,
  });

  const save = async (input: TInput, editItem: TItem | null = null) => {
    if (!session) return;

    await saveItem(session.id, input, editItem);
    await client.invalidateQueries({ queryKey: itemQueryKey });
  };

  const remove = async (item: TItem) => {
    if (!session) return;

    await deleteItem(session.id, item.id);
    await client.invalidateQueries({ queryKey: itemQueryKey });
  };

  return { query, save, remove };
}
