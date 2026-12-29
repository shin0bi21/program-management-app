import { useCallback, useEffect, useMemo, useState } from 'react';

import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { Task } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

interface UseTaskSelectionOptions {
  staff: StaffReference[];
  staffReady: boolean;
}

/**
 * Keeps the clicked task as temporary selection context for dashboards.
 * @param options - Current staff choices supplied by the page.
 * @example useTaskSelection({ staff, staffReady: true }).selectedTask
 */
export default function useTaskSelection({
  staff,
  staffReady,
}: UseTaskSelectionOptions) {
  const [staffId, setStaffId] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const selectedStaffId = selectedTask?.staffId ?? staffId;

  const selectedStaff = useMemo(
    () => staff.find(staffMember => staffMember.id === selectedStaffId) ?? null,
    [staff, selectedStaffId],
  );

  // Preserve a valid selection, then prefer a writable staff member before a readable fallback.
  useEffect(() => {
    if (!staffReady) return;
    if (selectedStaffId && staff.some(staffMember => staffMember.id === selectedStaffId)) {
      if (staffId !== selectedStaffId) setStaffId(selectedStaffId);
      return;
    }

    const fallbackStaffId = staff.find(staffMember => staffMember.writable)?.id
      ?? staff[0]?.id
      ?? null;

    setStaffId(fallbackStaffId);
    setSelectedTask(null);
  }, [staffId, staff, staffReady, selectedStaffId]);

  // Selection transitions.
  const selectTask = useCallback((task: Task) => {
    setStaffId(task.staffId);
    setSelectedTask(task);
  }, []);

  const selectStaff = useCallback((staffId: string) => {
    setStaffId(staffId);
    setSelectedTask(null);
  }, []);

  const removeSelectedTask = useCallback((taskId: string) => {
    setSelectedTask(current => current?.id === taskId ? null : current);
  }, []);

  const onTaskSynced = useCallback((task: Task) => {
    setSelectedTask(current => current?.id === task.id ? task : current);
  }, []);

  return {
    selectedStaffId,
    selectedStaff,
    selectedTaskId: selectedTask?.id ?? null,
    selectedTask,
    selectTask,
    selectStaff,
    removeSelectedTask,
    onTaskSynced,
  };
}
