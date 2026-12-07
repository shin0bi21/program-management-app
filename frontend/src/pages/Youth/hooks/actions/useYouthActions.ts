import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  setYouth,
  setYouthContacts,
  type SetYouthContactInput,
  type SetYouthInput,
} from '../../api/youth.api';
import { setAttendance, type YouthAttendanceResult } from '../../components/YouthAttendanceModal/api/youthAttendance.api';
import type { YouthModalTarget, YouthProfile } from '../../types';
import { replaceInfiniteListRow } from '../../../../query/infiniteListCache';
import { updateProgramCycleAssignments } from '../../../Programming/Programs/hooks/actions/programCycleAssignmentCache';

interface UseYouthActionsOptions {
  youthQueryKey: readonly unknown[];
  youthTableQueryKey: readonly unknown[];
  onYouthSynced: (profile: YouthProfile) => void;
}

/**
 * Owns Youth profile, primary-contact and attendance writes, the youth editor target, and their cache reconciliation.
 * @param options.youthQueryKey - Youth query prefix shared with the attendance dashboard.
 * @param options.youthTableQueryKey - Youth table query prefix.
 * @param options.onYouthSynced - Updates the selected profile when its saved response arrives.
 * @example useYouthActions({ youthQueryKey, youthTableQueryKey, onYouthSynced: selection.updateSelectedProfile })
 */
export function useYouthActions({ youthQueryKey, youthTableQueryKey, onYouthSynced }: UseYouthActionsOptions) {
  const queryClient = useQueryClient();
  const [youthModalTarget, setYouthModalTarget] = useState<YouthModalTarget | null>(null);
  const editedYouth = youthModalTarget && youthModalTarget.mode !== 'add' ? youthModalTarget.youth : null;

  // Cache synchronization.
  const syncSavedYouth = useCallback((savedYouth: YouthProfile) => {
    replaceInfiniteListRow(queryClient, youthTableQueryKey, savedYouth);
    onYouthSynced(savedYouth);
  }, [queryClient, youthTableQueryKey, onYouthSynced]);

  const syncAttendance = useCallback((saved: YouthAttendanceResult) => {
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
  const openAddYouth = useCallback(() => setYouthModalTarget({ mode: 'add' }), []);
  const openEditYouth = useCallback((youth: YouthProfile) => setYouthModalTarget({ mode: 'edit', youth }), []);
  const openContact = useCallback((youth: YouthProfile) => setYouthModalTarget({ mode: 'contact', youth }), []);
  const closeYouthModal = useCallback(() => setYouthModalTarget(null), []);

  const saveYouth = useCallback(async (input: SetYouthInput): Promise<void> => {
    const saved = await setYouth(input, editedYouth?.id);
    if (editedYouth) {
      syncSavedYouth(saved);
      return;
    }

    void queryClient.invalidateQueries({ queryKey: youthTableQueryKey });
  }, [editedYouth, queryClient, syncSavedYouth, youthTableQueryKey]);

  const saveContacts = useCallback(async (contacts: SetYouthContactInput[]): Promise<void> => {
    if (!editedYouth) throw new Error('Select a youth profile to update contacts.');

    syncSavedYouth(await setYouthContacts(editedYouth.id, contacts));
  }, [editedYouth, syncSavedYouth]);

  // Attendance workflow.
  const saveAttendance = useCallback(async (...args: Parameters<typeof setAttendance>): Promise<void> => {
    syncAttendance(await setAttendance(...args));
  }, [syncAttendance]);

  return {
    youthModal: {
      target: youthModalTarget,
      openAdd: openAddYouth,
      openEdit: openEditYouth,
      openContact,
      save: saveYouth,
      saveContacts,
      close: closeYouthModal,
    },
    saveAttendance,
  };
}
