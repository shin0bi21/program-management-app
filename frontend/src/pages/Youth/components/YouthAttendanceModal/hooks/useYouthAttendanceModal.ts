import { useForm } from 'react-hook-form';

import type { AttendanceStatus } from '../../../../../../../backend/src/common/contracts/validation/programming';
import type { AttendanceProgramCycle, AttendanceYouth } from '../../../../../../../backend/src/common/contracts/attendance.schemas';
import type { setAttendance } from '../api/youthAttendance.api';

type AttendanceDraft = { statuses: Record<string, AttendanceStatus | ''> };

export interface UseYouthAttendanceModalOptions {
  programCycle: AttendanceProgramCycle;
  participant: AttendanceYouth;
}

/** Initializes the draft from saved statuses and builds the complete attendance replacement. */
export default function useYouthAttendanceModal({ programCycle, participant }: UseYouthAttendanceModalOptions) {
  const form = useForm<AttendanceDraft>({
    defaultValues: {
      statuses: Object.fromEntries(participant.sessions.map(session => [session.id, session.status ?? ''])),
    },
  });

  /**
   * Chooses one session's attendance status.
   * @param sessionId - ID of the session being edited.
   * @param status - Attendance choice; an empty choice saves the session without a status.
   * @example selectStatus('session-1', 'late') // draft.statuses['session-1'] becomes 'late'
   */
  const selectStatus = (sessionId: string, status: AttendanceStatus | '') => {
    form.setValue('statuses', { ...form.getValues('statuses'), [sessionId]: status });
  };

  return {
    draft: form.watch(),
    selectStatus,
    handleSubmit: (onSave: (input: Parameters<typeof setAttendance>) => void) =>
      form.handleSubmit(({ statuses }) => {
        const { programId, cycleId } = programCycle;
        onSave([
          participant.id,
          { programId, cycleId },
          participant.sessions.map(session => ({
            sessionId: session.id,
            status: statuses[session.id] || null,
            notes: session.notes,
          })),
        ]);
      }),
  };
}
