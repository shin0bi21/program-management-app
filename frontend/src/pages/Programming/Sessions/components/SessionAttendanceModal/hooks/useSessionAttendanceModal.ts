import { useController, useForm } from 'react-hook-form';

import { useYouthReferences } from '../../../../../../common/features/referenceData/hooks/useReferenceData';
import type { AttendanceStatus } from '../../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import type { SessionRosterMember, SetSessionAttendanceInput } from '../../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { getErrorMessage } from '../../../../../../http/errors';

export interface UseSessionAttendanceModalOptions {
  session: Session;
  roster: SessionRosterMember[];
}

interface SessionAttendanceDraft {
  youthIds: string[];
  statuses: Record<string, AttendanceStatus | ''>;
}

/** Builds attendance records from the loaded roster and the mounted draft. */
export default function useSessionAttendanceModal({ session, roster }: UseSessionAttendanceModalOptions) {
  const form = useForm<SessionAttendanceDraft>({
    defaultValues: {
      youthIds: roster.map(member => member.youthId),
      statuses: Object.fromEntries(roster.map(member => [member.youthId, member.status ?? ''])),
    },
  });
  const { field: youthIdsField } = useController({ control: form.control, name: 'youthIds' });

  const isOpenRoster = !session.enrollmentRequired;
  const youthQuery = useYouthReferences({ enabled: isOpenRoster });
  const youthLoading = isOpenRoster && youthQuery.isLoading;
  const youthError = isOpenRoster && youthQuery.error
    ? getErrorMessage(youthQuery.error, 'Could not load youth profiles')
    : undefined;

  /**
   * Chooses one enrolled member's attendance status.
   * @param youthId - ID of the enrolled roster member being edited.
   * @param status - Attendance choice; an empty choice omits the member from the saved records.
   * @example selectStatus('youth-1', 'absent') // draft.statuses['youth-1'] becomes 'absent'
   */
  const selectStatus = (youthId: string, status: AttendanceStatus | '') => {
    form.setValue('statuses', { ...form.getValues('statuses'), [youthId]: status });
  };

  /**
   * Saves the draft's attendance records; the owner reconciles the page before success shows.
   * An unchecked open roster saves [], replacing its saved check-ins.
   */
  const getRecords = ({ youthIds, statuses }: SessionAttendanceDraft) => {
    const attendance: SetSessionAttendanceInput['records'] = [];
    if (isOpenRoster) {
      for (const youthId of youthIds) {
        const savedMember = roster.find(member => member.youthId === youthId);
        attendance.push({ youthId, status: 'present', notes: savedMember?.notes ?? null });
      }
    } else {
      for (const member of roster) {
        const status = statuses[member.youthId];
        if (status) attendance.push({ youthId: member.youthId, status, notes: member.notes });
      }
    }

    return attendance;
  };

  return {
    draft: form.watch(),
    youth: youthQuery.data ?? [],
    youthLoading,
    youthError,
    isOpenRoster,
    retryYouth: youthQuery.refetch,
    selectYouthIds: youthIdsField.onChange,
    selectStatus,
    handleSubmit: (onSubmit: (records: SetSessionAttendanceInput['records']) => void) => (
      form.handleSubmit(input => onSubmit(getRecords(input)))
    ),
  };
}
