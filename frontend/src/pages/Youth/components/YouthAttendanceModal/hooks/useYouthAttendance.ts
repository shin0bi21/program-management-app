import { useForm } from 'react-hook-form';
import type { AttendanceStatus } from '../../../../../common/features/AttendanceStatusSelect/types';
import { getFormSubmitStatus } from '../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../http/errors';
import type { AttendanceGroup } from '../../../../../common/features/Attendance/api/attendance.api';
import type { YouthProfile } from '../../../types';
import type { setAttendance } from '../api/youthAttendance.api';

export interface UseYouthAttendanceOptions {
  youthId: YouthProfile['id'];
  attendance: AttendanceGroup;
  /** Persists the complete replacement and reconciles the page; rejects when the save fails. */
  onSave: (...args: Parameters<typeof setAttendance>) => Promise<void>;
}

/**
 * Edits one mounted attendance draft supplied by the dashboard and submits it through the opening owner.
 * @param options - Supplied attendance, youth identity and save action.
 * @example useYouthAttendance({ youthId, attendance, onSave }) // starts with saved statuses
 */
export default function useYouthAttendance({
  youthId,
  attendance,
  onSave,
}: UseYouthAttendanceOptions) {
  const sessions = attendance.youth.find(person => person.id === youthId)?.sessions ?? [];
  const { watch, getValues, setValue, handleSubmit, setError, formState } = useForm<{ selections: Record<string, AttendanceStatus | ''> }>({
    defaultValues: {
      selections: Object.fromEntries(sessions.map(session => [session.id, session.status ?? ''])),
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const { selections } = watch();
  const isFormLocked = submitStatus === 'submitting' || submitStatus === 'success';

  /**
   * Changes the supplied session's draft attendance while editing is available.
   * @example updateStatus(sessionId, "late")
   */
  const updateStatus = (sessionId: string, status: AttendanceStatus | '') => {
    if (isFormLocked) return;
    setValue('selections', { ...getValues('selections'), [sessionId]: status });
  };

  /**
   * Saves the complete draft, preserving failures for retry and successful feedback until close.
   * @example await save()
   */
  const save = handleSubmit(async ({ selections }) => {
    if (sessions.length === 0) {
      setError('root.submission', { type: 'blocked' });
      return;
    }

    const { programId, cycleId } = attendance.programCycle;
    try {
      await onSave(
        youthId,
        { programId, cycleId },
        sessions.map(session => ({
          sessionId: session.id,
          status: selections[session.id] || null,
          notes: session.notes,
        })),
      );
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save youth attendance') });
    }
  });

  return {
    selections,
    updateStatus,
    save,
    submitStatus,
    statusMessages: {
      submitting: 'Saving youth attendance...',
      success: 'Youth attendance saved.',
      error,
    },
    isFormLocked,
  };
}
