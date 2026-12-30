import type { SetYouthContactsInput, SetYouthInput, YouthProfile } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  setYouth,
  setYouthContacts,
} from '../../api/youth.api';
import { setAttendance } from '../../components/YouthAttendanceModal/api/youthAttendance.api';
import useOpenModal from '../../../../common/components/Modal/hooks/useOpenModal';
import YouthModal from '../../components/YouthModal/YouthModal';
import { replaceInfiniteListRow } from '../../../../query/infiniteListCache';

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
    const [youthId] = args;
    await setAttendance(...args);
    // Wait for the saved marks, so reopening the editor cannot start from the old ones.
    await queryClient.invalidateQueries({ queryKey: [...youthQueryKey, 'attendance', youthId] });
  }, [queryClient, youthQueryKey]);

  return {
    addYouth,
    editYouth,
    editContact,
    saveAttendance,
  };
}
