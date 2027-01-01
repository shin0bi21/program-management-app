import { useCallback, useEffect, useState } from 'react';

import useRecordSelection from '../../../../../common/components/PageContainer/hooks/useRecordSelection';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { Hours } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

interface UseHoursSelectionOptions {
  staff: readonly StaffReference[];
  currentUserId?: StaffReference['id'];
}

/**
 * Keeps the clicked entry and its staff member, starting on the signed-in user.
 * @param options - Visible staff and the signed-in user's ID.
 * @example useHoursSelection({ staff, currentUserId }).selectedStaff
 */
export default function useHoursSelection({ staff, currentUserId }: UseHoursSelectionOptions) {
  const selection = useRecordSelection<Hours>();
  const { selectedRecord, selectRecord } = selection;
  const [staffId, setStaffId] = useState<string | null>(null);

  // The staff member stays selected after their entry is deleted.
  useEffect(() => {
    if (selectedRecord) setStaffId(selectedRecord.staffId);
  }, [selectedRecord]);

  const selectStaff = useCallback((staffMember: StaffReference) => {
    setStaffId(staffMember.id);
    selectRecord(null);
  }, [selectRecord]);

  const selectedStaffId = selectedRecord?.staffId ?? staffId;
  const selectedStaff = staff.find(staffMember => staffMember.id === selectedStaffId)
    ?? staff.find(staffMember => staffMember.id === currentUserId)
    ?? null;

  return { ...selection, selectedStaff, selectStaff };
}
