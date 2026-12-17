import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';

import type { AttendanceStatus } from '../../../../../../../backend/src/contracts/common/validation/programming';
import type { AttendanceGroup, AttendanceYouth } from '../../../../../../../backend/src/contracts/programming/attendance/attendance.schemas';
import type { setAttendance } from '../api/youthAttendance.api';

type AttendanceDraft = { statuses: Record<string, AttendanceStatus | ''> };

export interface UseYouthAttendanceModalOptions {
  attendance: Pick<AttendanceGroup, 'programCycle'>;
  /** The youth's row in that attendance, with every session of the cycle. */
  participant: AttendanceYouth;
  /** Persists the complete replacement and reconciles the page; rejects when the save fails. */
  onSave: (...args: Parameters<typeof setAttendance>) => Promise<void>;
}

/**
 * Edits one mounted attendance draft supplied by the dashboard and submits it through the opening owner.
 * @param options - Supplied program cycle, the youth's sessions and save action.
 * @example useYouthAttendanceModal({ attendance, participant, onSave }) // starts with saved statuses
 */
export default function useYouthAttendanceModal({ attendance, participant, onSave }: UseYouthAttendanceModalOptions) {
  const form = useForm<AttendanceDraft>({
    defaultValues: {
      statuses: Object.fromEntries(participant.sessions.map(session => [session.id, session.status ?? ''])),
    },
  });

  /** Saves the complete replacement; a session without a status saves as unrecorded. */
  const save = useMutation({
    mutationFn: ({ statuses }: AttendanceDraft) => {
      const { programId, cycleId } = attendance.programCycle;
      return onSave(
        participant.id,
        { programId, cycleId },
        participant.sessions.map(session => ({
          sessionId: session.id,
          status: statuses[session.id] || null,
          notes: session.notes,
        })),
      );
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
    save,
    statusMessages: {
      pending: 'Saving youth attendance...',
      success: 'Youth attendance saved.',
      error: 'Could not save youth attendance',
    },
    selectStatus,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
