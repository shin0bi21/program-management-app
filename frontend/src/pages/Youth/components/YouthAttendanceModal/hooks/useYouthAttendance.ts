import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { AttendanceStatus } from '../../../../../common/features/AttendanceStatusSelect/types';
import { getFormSubmitStatus } from '../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../http/errors';
import { setAttendance, type YouthAttendanceResult } from '../api/youthAttendance.api';
import type { AttendanceGroup } from '../../../../../common/features/Attendance/api/attendance.api';

/**
 * Edits one mounted attendance draft supplied by the dashboard.
 * @param options - Supplied attendance, youth identity and saved-result callback.
 * @example useYouthAttendance({ youthId, attendance, onSaved }) // starts with saved statuses
 */
export default function useYouthAttendance({
  youthId,
  attendance,
  onSaved,
}: {
  youthId: string;
  attendance: AttendanceGroup;
  onSaved: (result: YouthAttendanceResult) => void | Promise<void>;
}) {
  const sessions = attendance.youth.find(person => person.id === youthId)?.sessions ?? [];
  const { watch, getValues, setValue, handleSubmit, setError, formState } = useForm<{ selections: Record<string, AttendanceStatus | ''> }>({
    defaultValues: {
      selections: Object.fromEntries(sessions.map(session => [session.id, session.status ?? ''])),
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const { selections } = watch();
  const [successMessage, setSuccessMessage] = useState('');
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
    let saved: YouthAttendanceResult;
    try {
      saved = await setAttendance(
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
      return;
    }

    let message = 'Youth attendance saved.';
    try {
      await onSaved(saved);
    } catch {
      message = 'Attendance was saved, but the page could not refresh. Reload to see it.';
    }
    setSuccessMessage(message);
  });

  return {
    selections,
    updateStatus,
    save,
    submitStatus,
    statusMessages: {
      submitting: 'Saving youth attendance...',
      success: successMessage,
      error,
    },
    isFormLocked,
  };
}
