import { useForm } from 'react-hook-form';
import type { AttendanceStatus } from '../../../../../common/features/AttendanceStatusSelect/types';
import { getFormSubmitStatus } from '../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../http/errors';
import type { AttendanceGroup, AttendanceYouth } from '../../../../../common/features/Attendance/api/attendance.api';
import type { setAttendance } from '../api/youthAttendance.api';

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
  const { watch, getValues, setValue, handleSubmit, setError, formState } = useForm<{ statuses: Record<string, AttendanceStatus | ''> }>({
    defaultValues: {
      statuses: Object.fromEntries(participant.sessions.map(session => [session.id, session.status ?? ''])),
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);

  /**
   * Chooses one session's attendance status.
   * @param sessionId - ID of the session being edited.
   * @param status - Attendance choice; an empty choice saves the session without a status.
   * @example selectStatus('session-1', 'late') // draft.statuses['session-1'] becomes 'late'
   */
  const selectStatus = (sessionId: string, status: AttendanceStatus | '') => {
    setValue('statuses', { ...getValues('statuses'), [sessionId]: status });
  };

  /**
   * Saves the complete draft, preserving failures for retry and successful feedback until close.
   * @example await submit() // replaces the youth's attendance for this program cycle
   */
  const submit = handleSubmit(async ({ statuses }) => {
    const { programId, cycleId } = attendance.programCycle;
    try {
      await onSave(
        participant.id,
        { programId, cycleId },
        participant.sessions.map(session => ({
          sessionId: session.id,
          status: statuses[session.id] || null,
          notes: session.notes,
        })),
      );
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save youth attendance') });
    }
  });

  return {
    draft: watch(),
    submitStatus,
    statusMessages: {
      submitting: 'Saving youth attendance...',
      success: 'Youth attendance saved.',
      error,
    },
    selectStatus,
    submit,
  };
}
