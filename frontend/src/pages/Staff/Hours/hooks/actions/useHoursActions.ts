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
import type { CreateHoursInput, EditHoursInput, Hours } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

import type { AddHoursFormContext, HoursCalendarCache } from '../../types';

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
  const openModal = useOpenModal();
  const calendarCacheRef = useRef<HoursCalendarCache | null>(null);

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

  const saveHours = useCallback(async (input: CreateHoursInput, item?: Hours) => {
    const patch = item
      ? Object.fromEntries(Object.entries(input).filter(([field, value]) => item[field as keyof Hours] !== value))
      : input;
    if (!Object.keys(patch).length) return;

    const saved = await setHours(patch, item?.id);
    // Changing staff or date can move the entry into or out of filtered results.
    const reloadTable = !item || saved.staffId !== item.staffId || saved.date !== item.date;
    syncHours(saved, reloadTable);
  }, [syncHours]);

  const patchHours = useCallback(async (item: Hours, patch: EditHoursInput) => {
    const saved = await setHours(patch, item.id);
    // Changing staff can move the entry between staff-filtered views; date edits stay in place so out-of-order notice shows.
    const reloadTable = saved.staffId !== item.staffId;
    syncHours(saved, reloadTable);
    return saved;
  }, [syncHours]);

  const openAddHoursModal = useCallback((context: Partial<AddHoursFormContext>) => {
    openModal(HoursModal, { context, onSave: saveHours });
  }, [openModal, saveHours]);

  const openEditHoursModal = useCallback((item: Hours) => {
    openModal(HoursModal, { item, onSave: saveHours });
  }, [openModal, saveHours]);

  // Placement workflow (drag-and-drop move).
  const [actionError, setActionError] = useState<string | null>(null);

  const moveHours = useCallback(async (item: Hours, date: Hours['date']) => {
    const previous = item;
    setActionError(null);
    calendarCacheRef.current?.upsert({ ...previous, date });

    try {
      const updated = await setHours({ date }, item.id);
      syncHours(updated, updated.date !== previous.date);
    } catch {
      calendarCacheRef.current?.upsert(previous);
      setActionError('Unable to move logged hours. The hours were returned to their original day.');
    }
  }, [syncHours]);

  // Delete workflow (confirmation and removal).
  const deleteHoursAction = useCallback(async (target: Hours) => {
    await deleteHours(target.id);
    removeInfiniteListRow(queryClient, hoursTableQueryKey, target.id);
    calendarCacheRef.current?.remove(target.id);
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
    patch: patchHours,
    move: moveHours,
    delete: requestDelete,
    actionError,
    calendarCacheRef,
  };
}
