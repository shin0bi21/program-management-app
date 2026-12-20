import { useRef } from 'react';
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
 * Loads and reconciles the selected session's dashboard items.
 * @param options - Current saved session, and resource endpoints.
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
  const currentSessionId = useRef(session?.id);
  currentSessionId.current = session?.id;
  const itemQueryKey = [...queryKey, session?.id, resourceKey];
  const query = useQuery({
    queryKey: itemQueryKey,
    queryFn: ({ signal }) => load(session!.id, { signal }),
    enabled: session !== null,
  });

  /**
   * Keeps a departing session's async work from refreshing the active query.
   * @example isCurrentTarget() // false after the selected session changes
   */
  const isCurrentTarget = () => currentSessionId.current === session?.id;
  const reload = async () => {
    if (!isCurrentTarget()) return;

    await query.refetch();
  };
  const save = async (input: TInput, editItem: TItem | null = null) => {
    if (!session || !isCurrentTarget()) return;

    await saveItem(session.id, input, editItem);
    await reload();
  };

  const remove = async (item: TItem) => {
    if (!session || !isCurrentTarget()) return;

    await deleteItem(session.id, item.id);
    if (!isCurrentTarget()) return;

    // Confirmed deletion remains authoritative if the follow-up list refresh fails.
    client.setQueryData<TItem[]>(itemQueryKey, current => current?.filter(candidate => candidate.id !== item.id));
    await reload();
  };

  return { query, save, remove };
}
