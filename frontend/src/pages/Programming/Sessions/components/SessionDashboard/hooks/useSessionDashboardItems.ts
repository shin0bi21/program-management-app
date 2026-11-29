import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import type { ConfirmAction } from '../../../../../../common/components/ConfirmModal/types';
import usePageMessageReporter from '../../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { RequestOptions } from '../../../../../../http/client';
import type { Session } from '../../../../../../common/features/programming/sessions/types';

interface SessionDashboardItem {
  id: string;
}

interface DeleteConfirmationCopy {
  title: string;
  message: string;
  successMessage: string;
}

export interface SessionDashboardItemsOptions<TItem extends SessionDashboardItem, TInput = never> {
  queryKey: readonly unknown[];
  resourceKey: string;
  session: Session | null;
  load: (sessionId: string, opts?: RequestOptions) => Promise<TItem[]>;
  loadErrorMessage: string;
  saveItem: (sessionId: string, input: TInput, editItem: TItem | null) => Promise<unknown>;
  deleteItem: (sessionId: string, itemId: string) => Promise<unknown>;
  deleteConfirmation: (item: TItem) => DeleteConfirmationCopy;
}

export interface SessionDashboardItemsWorkflow<TItem extends SessionDashboardItem, TInput = never> {
  query: UseQueryResult<TItem[]>;
  editorTarget: Session | null;
  editItem: TItem | null;
  detailItem: TItem | null;
  confirmAction: ConfirmAction | null;
  save: (input: TInput) => Promise<void>;
  reload: () => Promise<void>;
  openAdd: () => void;
  openEdit: (item: TItem) => void;
  closeEditor: () => void;
  setDetailItem: (item: TItem | null) => void;
  requestDelete: (item: TItem) => void;
  closeConfirmation: () => void;
}

/**
 * Owns a selected session's dashboard-card item query and ID-based editor, viewer, and delete targets.
 * Saved items resolve from the current session and complete query result; drafts stay with modals.
 * @param options - Current saved session, resource endpoints, and delete confirmation copy.
 * @example useSessionDashboardItems({ queryKey: ['sessions'], resourceKey: 'notes', ... })
 */
export default function useSessionDashboardItems<TItem extends SessionDashboardItem, TInput = never>({
  queryKey,
  resourceKey,
  session,
  load,
  loadErrorMessage,
  saveItem,
  deleteItem,
  deleteConfirmation,
}: SessionDashboardItemsOptions<TItem, TInput>): SessionDashboardItemsWorkflow<TItem, TInput> {
  const client = useQueryClient();
  const currentSessionId = useRef(session?.id);
  currentSessionId.current = session?.id;
  const [editorSessionId, setEditorSessionId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  const itemQueryKey = [...queryKey, session?.id, resourceKey];
  const query = useQuery({
    queryKey: itemQueryKey,
    queryFn: ({ signal }) => load(session!.id, { signal }),
    enabled: session !== null,
  });

  const editItem = query.data?.find(item => item.id === editId) ?? null;
  const detailItem = query.data?.find(item => item.id === detailId) ?? null;
  const isEditorAvailable = editId === null || editItem !== null;
  const editorTarget = session?.id === editorSessionId && isEditorAvailable ? session : null;
  const retryAction = useMemo(() => ({ label: 'Retry', onClick: query.refetch }), [query.refetch]);
  usePageMessageReporter(undefined, query.error ? loadErrorMessage : null, retryAction);

  useEffect(() => {
    setEditorSessionId(null);
    setEditId(null);
    setDetailId(null);
    setConfirmAction(null);
  }, [session?.id]);

  /**
   * Keeps a departing session's async work from refreshing the active query.
   * @example isCurrentTarget() // false after the selected session changes
   */
  const isCurrentTarget = () => currentSessionId.current === session?.id;
  const reload = async () => {
    if (!isCurrentTarget()) return;

    await query.refetch();
  };
  const save = async (input: TInput) => {
    if (!session || !isCurrentTarget()) return;

    await saveItem(session.id, input, editItem);
    await reload();
  };
  const openAdd = () => {
    if (!session) return;

    setEditId(null);
    setEditorSessionId(session.id);
  };
  const openEdit = (item: TItem) => {
    if (!session) return;

    setEditId(item.id);
    setEditorSessionId(session.id);
  };
  const closeEditor = () => {
    setEditorSessionId(null);
    setEditId(null);
  };
  const setDetailItem = (item: TItem | null) => {
    setDetailId(item?.id ?? null);
  };
  const requestDelete = (item: TItem) => {
    if (!session) return;

    const copy = deleteConfirmation(item);
    setConfirmAction({
      ...copy,
      confirmVariant: 'danger',
      onConfirm: async () => {
        if (!isCurrentTarget()) return;

        await deleteItem(session.id, item.id);
        if (!isCurrentTarget()) return;

        // Confirmed deletion remains authoritative if the follow-up list refresh fails.
        client.setQueryData<TItem[]>(itemQueryKey, current =>
          current?.filter(candidate => candidate.id !== item.id),
        );
        setDetailId(current => current === item.id ? null : current);
        await reload();
      },
    });
  };
  const closeConfirmation = () => setConfirmAction(null);

  return {
    query,
    editorTarget,
    editItem,
    detailItem,
    confirmAction,
    save,
    reload,
    openAdd,
    openEdit,
    closeEditor,
    setDetailItem,
    requestDelete,
    closeConfirmation,
  };
}
