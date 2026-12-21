import type { SetYouthContactsInput, SetYouthInput, YouthProfile } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  setYouth,
  setYouthContacts,
} from '../../api/youth.api';
import { setAttendance } from '../../components/YouthAttendanceModal/api/youthAttendance.api';
import type { SetYouthAttendanceResult } from '../../../../../../backend/src/common/contracts/attendance.schemas';
import useOpenModal from '../../../../common/components/Modal/hooks/useOpenModal';
import YouthModal from '../../components/YouthModal/YouthModal';
import { replaceInfiniteListRow } from '../../../../query/infiniteListCache';
import { updateProgramCycleAssignments } from '../../../Programming/Programs/hooks/actions/programCycleAssignmentCache';

interface UseYouthActionsOptions {
  youthQueryKey: readonly unknown[];
  youthTableQueryKey: readonly unknown[];
  onYouthSynced: (profile: YouthProfile) => void;
}

/**
 * Owns Youth profile, primary-contact and attendance writes and reconciles their cached results.
 * @param options.youthQueryKey - Youth query prefix shared with the attendance dashboard.
 * @param options.youthTableQueryKey - Youth table query prefix.
 * @param options.onYouthSynced - Updates the selected profile when its saved response arrives.
 * @example useYouthActions({ youthQueryKey, youthTableQueryKey, onYouthSynced: selection.updateSelectedProfile })
 */
export function useYouthActions({ youthQueryKey, youthTableQueryKey, onYouthSynced }: UseYouthActionsOptions) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal();

  // Cache synchronization.
  const syncSavedYouth = useCallback((savedYouth: YouthProfile) => {
    replaceInfiniteListRow(queryClient, youthTableQueryKey, savedYouth);
    onYouthSynced(savedYouth);
  }, [queryClient, youthTableQueryKey, onYouthSynced]);

  const syncAttendance = useCallback((saved: SetYouthAttendanceResult) => {
    syncSavedYouth(saved.updatedYouth);
    void queryClient.invalidateQueries({ queryKey: [...youthQueryKey, 'attendance', saved.updatedYouth.id] });
    for (const session of saved.updatedSessions ?? []) {
      replaceInfiniteListRow(queryClient, ['sessions', 'table'], session);
      void queryClient.invalidateQueries({ queryKey: ['sessions', session.id, 'roster'] });
    }
    if (saved.updatedProgramCycle) {
      updateProgramCycleAssignments(queryClient, [saved.updatedProgramCycle]);
    }
    void queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-assignments'] });
    void queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-attendance'] });
  }, [queryClient, syncSavedYouth, youthQueryKey]);

  // Youth profile and primary-contact workflows.
  const saveYouth = useCallback(async (input: SetYouthInput, youth?: YouthProfile) => {
    const saved = await setYouth(input, youth?.id);
    if (youth) {
      syncSavedYouth(saved);
      return;
    }

    void queryClient.invalidateQueries({ queryKey: youthTableQueryKey });
  }, [queryClient, syncSavedYouth, youthTableQueryKey]);

  const addYouth = useCallback(() => openModal(YouthModal, { onSave: saveYouth }), [openModal, saveYouth]);
  const editYouth = useCallback((youthData: YouthProfile) => openModal(YouthModal, {
    youthData,
    onSave: input => saveYouth(input, youthData),
  }), [openModal, saveYouth]);
  const editContact = useCallback((youthData: YouthProfile) => openModal(YouthModal, {
    mode: 'contact',
    youthData,
    onSave: async (contacts: SetYouthContactsInput['contacts']) => {
      syncSavedYouth(await setYouthContacts(youthData.id, contacts));
    },
  }), [openModal, syncSavedYouth]);

  // Attendance workflow.
  const saveAttendance = useCallback(async (...args: Parameters<typeof setAttendance>) => {
    syncAttendance(await setAttendance(...args));
  }, [syncAttendance]);

  return {
    addYouth,
    editYouth,
    editContact,
    saveAttendance,
  };
}
