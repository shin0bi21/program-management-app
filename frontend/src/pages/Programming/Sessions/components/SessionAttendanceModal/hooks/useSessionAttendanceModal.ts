import { useController, useForm } from 'react-hook-form';

import type { SessionAttendanceRecord } from '../../../api/sessions.api';
import type { YouthReference } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { useYouthReferences } from '../../../../../../common/features/referenceData/hooks/useReferenceData';
import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import type { AttendanceStatus } from '../../../../../../common/features/AttendanceStatusSelect/types';
import type { Session } from '../../../../../../common/types/session';
import type { SessionRosterMember } from '../../../types';
import { getErrorMessage } from '../../../../../../http/errors';

interface SessionAttendanceDraft {
  youthIds: string[];
  statuses: Record<string, AttendanceStatus | ''>;
}

export interface UseSessionAttendanceModalOptions {
  session: Session;
  roster: SessionRosterMember[];
  onSave: (records: SessionAttendanceRecord[]) => Promise<void>;
}

/**
 * Edits attendance supplied by the opening dashboard for one mounted session form.
 * Open sessions check youth in as present; enrolled sessions edit roster statuses.
 * @param options.session - Saved session whose attendance is being edited.
 * @param options.roster - Already-loaded attendance supplied when the form opens.
 * @param options.onSave - Persists attendance records and reconciles page state.
 * @example Checking a new youth enables Save without changing supplied attendance.
 */
export default function useSessionAttendanceModal({
  session,
  roster,
  onSave,
}: UseSessionAttendanceModalOptions) {
  const { control, watch, getValues, setValue, handleSubmit, setError, formState } = useForm<SessionAttendanceDraft>({
    defaultValues: {
      youthIds: roster.map(member => member.youthId),
      statuses: Object.fromEntries(roster.map(member => [member.youthId, member.status ?? ''])),
    },
  });
  const { field: youthIdsField } = useController({ control, name: 'youthIds' });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const sessionTitle = session.title || `${session.program} session`;
  const draft = watch();

  const isOpenRoster = !session.enrollmentRequired;
  const youthQuery = useYouthReferences({ enabled: isOpenRoster });
  const youthLoading = isOpenRoster && youthQuery.isLoading;
  const youthError = isOpenRoster && youthQuery.error
    ? getErrorMessage(youthQuery.error, 'Could not load youth profiles')
    : undefined;

  let youth: YouthReference[] = [];
  if (isOpenRoster) {
    youth = [...(youthQuery.data ?? [])];
    const youthIds = new Set(youth.map(profile => profile.id));
    // Keep saved attendees available even if the current youth lookup no longer includes them.
    for (const member of roster) {
      if (!youthIds.has(member.youthId)) {
        youth.push({ id: member.youthId, firstName: member.firstName, lastName: member.lastName });
      }
    }
    youth.sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  }

  /**
   * Chooses one enrolled member's attendance status.
   * @param youthId - ID of the enrolled roster member being edited.
   * @param status - Attendance choice; an empty choice omits the member from the saved records.
   * @example selectStatus('youth-1', 'absent') // draft.statuses['youth-1'] becomes 'absent'
   */
  const selectStatus = (youthId: string, status: AttendanceStatus | '') => {
    setValue('statuses', { ...getValues('statuses'), [youthId]: status });
  };

  /**
   * Saves the draft, then awaits page reconciliation before showing success; failed writes stay retryable.
   * @returns Resolves after saving and page reconciliation, or after recording a write failure.
   * @example An unchecked open roster saves [], replacing its saved check-ins.
   */
  const submit = handleSubmit(async ({ youthIds, statuses }) => {
    const attendance: SessionAttendanceRecord[] = [];
    if (isOpenRoster) {
      for (const youthId of youthIds) {
        const savedMember = roster.find(member => member.youthId === youthId);
        attendance.push({
          youthId,
          status: 'present',
          notes: savedMember?.notes ?? null,
        });
      }
    } else {
      for (const member of roster) {
        const status = statuses[member.youthId];
        if (!status) continue;

        attendance.push({ youthId: member.youthId, status, notes: member.notes });
      }
    }

    try {
      await onSave(attendance);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save attendance') });
    }
  });

  return {
    draft,
    youth,
    youthLoading,
    youthError,
    isOpenRoster,
    submitStatus,
    statusMessages: {
      submitting: `Saving attendance for ${sessionTitle}...`,
      success: `Attendance successfully saved for ${sessionTitle}.`,
      error,
    },
    selectYouthIds: youthIdsField.onChange,
    selectStatus,
    submit,
  };
}
