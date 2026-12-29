import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import HoursModal from '../../components/HoursModal/HoursModal';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import {
  deleteHours,
  setHours,
} from '../../api/hours.api';
import type { Hours, SetHoursInput } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

interface UseHoursActionsOptions {
  hoursQueryKey: readonly unknown[];
  hoursTableQueryKey: readonly unknown[];
}

/**
 * Coordinates Hours modal/confirmation workflows, mutations, and cache reconciliation.
 * @param options - Query prefixes for reconciling changed or deleted entries.
 * @example actions.move(item, date) // saves and reconciles the moved entry
 */
export default function useHoursActions({
  hoursQueryKey,
  hoursTableQueryKey,
}: UseHoursActionsOptions) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal();
  const calendarCacheRef = useRef<{ upsert: (entry: Hours) => void; remove: (entry: Hours) => void } | null>(null);

  // Cache reconciliation.
  const refreshOverview = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [...hoursQueryKey, 'dashboard'] });
  }, [queryClient, hoursQueryKey]);

  const syncHours = useCallback((entry: Hours, reloadTable = false) => {
    if (reloadTable) {
      void queryClient.invalidateQueries({ queryKey: hoursTableQueryKey });
    } else {
      replaceInfiniteListRow(queryClient, hoursTableQueryKey, entry);
    }
    calendarCacheRef.current?.upsert(entry);
    refreshOverview();
  }, [hoursTableQueryKey, queryClient, refreshOverview]);

  const saveHours = useCallback(async (input: SetHoursInput, item?: Hours) => {
    const saved = await setHours(input, item?.id);
    // Changing staff or date can move the entry into or out of filtered results.
    const reloadTable = !item || saved.staffId !== item.staffId || saved.date !== item.date;
    syncHours(saved, reloadTable);
  }, [syncHours]);

  const openAddHoursModal = useCallback((context: Partial<Pick<Hours, 'staffId' | 'date'>>) => {
    openModal(HoursModal, { context, onSave: saveHours });
  }, [openModal, saveHours]);

  const openEditHoursModal = useCallback((item: Hours) => {
    openModal(HoursModal, { item, onSave: saveHours });
  }, [openModal, saveHours]);

  // Placement workflow (drag-and-drop move).
  const [actionError, setActionError] = useState<string | null>(null);

  const moveHours = useCallback(async (item: Hours, date: Hours['date']) => {
    setActionError(null);

    try {
      await saveHours({
        staffId: item.staffId,
        programId: item.programId,
        category: item.category,
        date,
        hours: item.hours,
        note: item.note,
      }, item);
    } catch {
      setActionError('Unable to move logged hours.');
    }
  }, [saveHours]);

  // Delete workflow (confirmation and removal).
  const deleteHoursAction = useCallback(async (target: Hours) => {
    await deleteHours(target.id);
    removeInfiniteListRow(queryClient, hoursTableQueryKey, target.id);
    calendarCacheRef.current?.remove(target);
    refreshOverview();
  }, [hoursTableQueryKey, queryClient, refreshOverview]);

  const requestDelete = useCallback((target: Hours) => {
    openModal(ConfirmModal, {
      title: 'Delete logged hours',
      message: `Delete these ${target.categoryLabel.toLowerCase()} hours?`,
      action: 'delete',
      onConfirm: () => deleteHoursAction(target),
    });
  }, [openModal, deleteHoursAction]);

  return {
    add: openAddHoursModal,
    edit: openEditHoursModal,
    move: moveHours,
    delete: requestDelete,
    actionError,
    calendarCacheRef,
  };
}
