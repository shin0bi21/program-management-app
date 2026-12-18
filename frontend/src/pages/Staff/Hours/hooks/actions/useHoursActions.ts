import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import {
  deleteHours,
  setHours,
} from '../../api/hours.api';
import type { SetHoursInput, Hours } from '../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';

import type { AddHoursFormContext, HoursCalendarCache, HoursFormTarget } from '../../types';

interface UseHoursActionsOptions {
  hoursQueryKey: readonly unknown[];
  hoursTableQueryKey: readonly unknown[];
}

/**
 * Coordinates Hours modal/confirmation workflows, mutations, and cache reconciliation.
 * @param options - Query prefixes for reconciling changed or deleted entries.
 * @example actions.move(item, date) // reports a preview followed by the saved or restored entry
 */
export default function useHoursActions({
  hoursQueryKey,
  hoursTableQueryKey,
}: UseHoursActionsOptions) {
  const queryClient = useQueryClient();
  const calendarCacheRef = useRef<HoursCalendarCache | null>(null);

  // Cache reconciliation.
  const refreshOverview = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [...hoursQueryKey, 'dashboard'] });
  }, [queryClient, hoursQueryKey]);

  const syncHours = useCallback((entry: Hours, operation: 'create' | 'update' = 'update') => {
    if (operation === 'create') {
      void queryClient.invalidateQueries({ queryKey: hoursTableQueryKey });
    } else {
      replaceInfiniteListRow(queryClient, hoursTableQueryKey, entry);
    }
    calendarCacheRef.current?.upsert(entry);
    refreshOverview();
  }, [hoursTableQueryKey, queryClient, refreshOverview]);

  // Modal workflow (add, edit, save).
  const [hoursModalTarget, setHoursModalTarget] = useState<HoursFormTarget | null>(null);
  const editedItemId = hoursModalTarget?.mode === 'edit' ? hoursModalTarget.item.id : undefined;

  const openAddHoursModal = useCallback((context: Partial<AddHoursFormContext>) => {
    setHoursModalTarget({ mode: 'add', context });
  }, []);

  const openEditHoursModal = useCallback((target: Hours) => {
    setHoursModalTarget({ mode: 'edit', item: target });
  }, []);

  const closeHoursModal = useCallback(() => setHoursModalTarget(null), []);

  const saveHours = useCallback(async (input: SetHoursInput) => {
    const saved = await setHours(input, editedItemId);
    syncHours(saved, editedItemId ? 'update' : 'create');
  }, [editedItemId, syncHours]);

  // Placement workflow (drag-and-drop move).
  const [actionError, setActionError] = useState<string | null>(null);

  const moveHours = useCallback(async (item: Hours, date: Hours['date']) => {
    const previous = item;
    setActionError(null);
    calendarCacheRef.current?.upsert({ ...previous, date });

    try {
      const updated = await setHours({ date }, item.id);
      syncHours(updated);
    } catch {
      calendarCacheRef.current?.upsert(previous);
      setActionError('Unable to move logged hours. The hours were returned to their original day.');
    }
  }, [syncHours]);

  // Delete workflow (confirmation and removal).
  const [confirmation, setConfirmation] = useState<ConfirmAction | null>(null);

  const deleteHoursAction = useCallback(async (target: Hours) => {
    await deleteHours(target.id);
    removeInfiniteListRow(queryClient, hoursTableQueryKey, target.id);
    setHoursModalTarget(current => (
      current?.mode === 'edit' && current.item.id === target.id ? null : current
    ));
    calendarCacheRef.current?.remove(target.id);
    refreshOverview();
  }, [hoursTableQueryKey, queryClient, refreshOverview]);

  const requestDelete = useCallback((target: Hours) => {
    setConfirmation({
      title: 'Delete logged hours',
      message: `Delete these ${target.categoryLabel.toLowerCase()} hours?`,
      action: 'delete',
      onConfirm: () => deleteHoursAction(target),
    });
  }, [deleteHoursAction]);

  const closeConfirmation = useCallback(() => setConfirmation(null), []);

  return {
    add: openAddHoursModal,
    edit: openEditHoursModal,
    move: moveHours,
    delete: requestDelete,
    modal: {
      target: hoursModalTarget,
      save: saveHours,
      close: closeHoursModal,
    },
    confirmation: {
      action: confirmation,
      close: closeConfirmation,
    },
    actionError,
    calendarCacheRef,
  };
}
