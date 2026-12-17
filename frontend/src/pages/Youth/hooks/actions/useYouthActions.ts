import type { SetYouthContactsInput, SetYouthInput, YouthProfile } from '../../../../../../backend/src/contracts/youth/youth.schemas';
import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  setYouth,
  setYouthContacts,
} from '../../api/youth.api';
import { setAttendance } from '../../components/YouthAttendanceModal/api/youthAttendance.api';
import type { SetYouthAttendanceResult } from '../../../../../../backend/src/contracts/programming/attendance/attendance.schemas';
import { replaceInfiniteListRow } from '../../../../query/infiniteListCache';
import { updateProgramCycleAssignments } from '../../../Programming/Programs/hooks/actions/programCycleAssignmentCache';

/** Open youth editor: a new profile, a saved profile, or a saved profile's primary contact. */
type YouthModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; youth: YouthProfile }
  | { mode: 'contact'; youth: YouthProfile };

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
  const openAddYouth = useCallback(() => setYouthModalTarget({ mode: 'add' }), []);
  const openEditYouth = useCallback((youth: YouthProfile) => setYouthModalTarget({ mode: 'edit', youth }), []);
  const openContact = useCallback((youth: YouthProfile) => setYouthModalTarget({ mode: 'contact', youth }), []);
  const closeYouthModal = useCallback(() => setYouthModalTarget(null), []);

  const saveYouth = useCallback(async (input: SetYouthInput) => {
    const saved = await setYouth(input, editedYouth?.id);
    if (editedYouth) {
      syncSavedYouth(saved);
      return;
    }

    void queryClient.invalidateQueries({ queryKey: youthTableQueryKey });
  }, [editedYouth, queryClient, syncSavedYouth, youthTableQueryKey]);

  const saveContacts = useCallback(async (contacts: SetYouthContactsInput['contacts']) => {
    if (!editedYouth) throw new Error('Select a youth profile to update contacts.');

    syncSavedYouth(await setYouthContacts(editedYouth.id, contacts));
  }, [editedYouth, syncSavedYouth]);

  // Attendance workflow.
  const saveAttendance = useCallback(async (...args: Parameters<typeof setAttendance>) => {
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
