import { useCallback, useState } from 'react';

import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { Hours } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

interface UseHoursSelectionOptions {
  staff: readonly StaffReference[];
  currentUserId?: Hours['staffId'];
}

/**
 * Tracks shared staff selection and the last clicked entry’s row ID.
 * @param options - Visible staff and the signed-in user's ID for default selection.
 * @example selection.selectRow(entry) // selects its staff member
 */
export default function useHoursSelection({
  staff,
  currentUserId,
}: UseHoursSelectionOptions) {
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);

  const selectRow = useCallback((entry: Hours) => {
    setSelectedRowId(entry.id);
    setSelectedStaffId(entry.staffId);
  }, []);

  const selectStaff = useCallback((staffId: string) => {
    setSelectedStaffId(staffId);
    setSelectedRowId(null);
  }, []);

  const selectedStaff = staff.find(staffMember => staffMember.id === selectedStaffId)
    ?? staff.find(staffMember => staffMember.id === currentUserId)
    ?? null;

  return {
    selectedRowId,
    selectedStaff,
    selectRow,
    selectStaff,
  };
}
