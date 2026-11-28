import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import {
  deleteHours,
  setHours,
  type HoursMutationResult,
} from '../../api/hours.api';
import type { HoursFormTarget } from '../../components/HoursModal/hooks/useHoursModal';

import type { Task } from '../../../Tasks/types';

import type {
  AddHoursFormContext,
  Hours,
  HoursActions,
} from '../../types';

interface UseHoursActionsOptions {
  hoursQueryKey: readonly unknown[];
  hoursTableQueryKey: readonly unknown[];
  taskQueryKey: readonly unknown[];
  onItemChanged?: (item: Hours) => void;
  onItemRemoved?: (itemId: Hours['id']) => void;
}

/**
 * Coordinates Hours modal/confirmation workflows, mutations, and cache reconciliation.
 * @param options - Query prefixes and callbacks for reconciling changed or deleted entries.
 * @example actions.move(item, date) // reports a preview followed by the saved or restored entry
 */
export default function useHoursActions({
  hoursQueryKey,
  hoursTableQueryKey,
  taskQueryKey,
  onItemChanged,
  onItemRemoved,
}: UseHoursActionsOptions): HoursActions {
  const queryClient = useQueryClient();
  const [hoursModalTarget, setHoursModalTarget] = useState<HoursFormTarget | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmAction | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [pendingItemIds, setPendingItemIds] = useState<ReadonlySet<Hours['id']>>(() => new Set());
  const pendingItemIdsRef = useRef(new Set<Hours['id']>());

  const startItemAction = useCallback((itemId: Hours['id']) => {
    if (pendingItemIdsRef.current.has(itemId)) return false;
    pendingItemIdsRef.current.add(itemId);
    setPendingItemIds(new Set(pendingItemIdsRef.current));
    return true;
  }, []);

  const finishItemAction = useCallback((itemId: Hours['id']) => {
    pendingItemIdsRef.current.delete(itemId);
    setPendingItemIds(new Set(pendingItemIdsRef.current));
  }, []);

  const isItemPending = useCallback(
    (itemId: Hours['id']) => pendingItemIds.has(itemId),
    [pendingItemIds],
  );

  const refreshOverview = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [...hoursQueryKey, 'dashboard'] });
  }, [queryClient, hoursQueryKey]);

  const syncTasks = useCallback((tasks: Task[] = []) => {
    if (!tasks.length) return;

    for (const task of tasks) {
      replaceInfiniteListRow(queryClient, [...taskQueryKey, 'table'], task);
    }
    void queryClient.invalidateQueries({ queryKey: [...taskQueryKey, 'overview'] });
    void queryClient.invalidateQueries({ queryKey: [...taskQueryKey, 'hours-options'] });
  }, [queryClient, taskQueryKey]);

  const syncHours = useCallback((saved: HoursMutationResult, operation: 'create' | 'update' = 'update') => {
    const { updatedTasks, ...entry } = saved;
    if (operation === 'create') {
      void queryClient.invalidateQueries({ queryKey: hoursTableQueryKey });
    } else {
      replaceInfiniteListRow(queryClient, hoursTableQueryKey, entry);
    }
    onItemChanged?.(entry);
    syncTasks(updatedTasks);
    refreshOverview();
  }, [hoursTableQueryKey, onItemChanged, queryClient, refreshOverview, syncTasks]);

  const saveHours = useCallback(async (input: Partial<Hours>, itemId?: Hours['id'], completeTask = false) => {
    if (itemId && !startItemAction(itemId)) return;

    try {
      const saved = itemId
        ? await setHours(input, itemId)
        : await setHours(input, undefined, completeTask);
      syncHours(saved, itemId ? 'update' : 'create');
    } finally {
      if (itemId) {
        finishItemAction(itemId);
      }
    }
  }, [finishItemAction, startItemAction, syncHours]);

  const moveHours = useCallback(async (item: Hours, date: Hours['date']) => {
    if (!startItemAction(item.id)) return;

    const previous = item;
    setMoveError(null);
    onItemChanged?.({ ...previous, date });

    try {
      const updated = await setHours({ date }, item.id);
      syncHours(updated);
    } catch {
      onItemChanged?.(previous);
      setMoveError('Unable to move logged hours. The hours were returned to their original day.');
    } finally {
      finishItemAction(item.id);
    }
  }, [finishItemAction, onItemChanged, startItemAction, syncHours]);

  const deleteHoursAction = useCallback(async (target: Hours) => {
    if (!startItemAction(target.id)) return;

    try {
      const deleted = await deleteHours(target.id);
      removeInfiniteListRow(queryClient, hoursTableQueryKey, target.id);
      setHoursModalTarget(current => (
        current?.mode === 'edit' && current.item.id === target.id ? null : current
      ));
      onItemRemoved?.(target.id);
      refreshOverview();
      syncTasks(deleted.updatedTasks);
    } finally {
      finishItemAction(target.id);
    }
  }, [finishItemAction, hoursTableQueryKey, onItemRemoved, queryClient, refreshOverview, startItemAction, syncTasks]);

  const editedItemId = hoursModalTarget?.mode === 'edit' ? hoursModalTarget.item.id : undefined;

  const openAddHoursModal = useCallback((context: Partial<AddHoursFormContext>) => {
    setHoursModalTarget({ mode: 'add', context });
  }, []);

  const openEditHoursModal = useCallback((target: Hours) => {
    setHoursModalTarget({ mode: 'edit', item: target });
  }, []);

  const closeHoursModal = useCallback(() => setHoursModalTarget(null), []);

  const submitHours = useCallback(
    (input: Partial<Hours>, completeTask: boolean) => saveHours(input, editedItemId, completeTask),
    [editedItemId, saveHours],
  );

  const requestDelete = useCallback((target: Hours) => {
    setConfirmation({
      title: 'Delete logged hours',
      message: `Delete these ${target.categoryLabel.toLowerCase()} hours?`,
      confirmVariant: 'danger',
      onConfirm: () => deleteHoursAction(target),
    });
  }, [deleteHoursAction]);

  const closeConfirmation = useCallback(() => setConfirmation(null), []);

  return {
    isItemPending,
    add: openAddHoursModal,
    edit: openEditHoursModal,
    move: moveHours,
    delete: requestDelete,
    modal: {
      target: hoursModalTarget,
      close: closeHoursModal,
      save: submitHours,
    },
    confirmation: {
      action: confirmation,
      close: closeConfirmation,
    },
    moveError,
  };
}
