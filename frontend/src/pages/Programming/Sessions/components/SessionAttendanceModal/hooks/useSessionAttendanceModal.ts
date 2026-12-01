import type { BaseSyntheticEvent } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';

import type { SessionAttendanceRecord } from '../../../api/sessions.api';
import {
  getAttendanceYouth,
  type AttendanceYouth,
} from '../api/sessionAttendance.api';
import { getFormSubmitStatus, type SubmitStatus, type SubmitStatusMessages } from '../../../../../../common/components/Modal/submitStatus';
import type { AttendanceStatus } from '../../../../../../common/features/AttendanceStatusSelect/types';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import type { SessionRosterMember } from '../../../types';
import { getErrorMessage } from '../../../../../../http/errors';

const SESSION_QUERY_KEY = ['sessions'] as const;

interface SessionAttendanceDraft {
  selectedYouthIds: string[];
  selections: Record<string, AttendanceStatus | ''>;
}

interface UseSessionAttendanceModalOptions {
  session: Session;
  roster: SessionRosterMember[];
  onSave: (records: SessionAttendanceRecord[]) => Promise<void>;
}

interface SessionAttendanceModalWorkflow {
  roster: SessionRosterMember[];
  selectedYouthIds: string[];
  hasAttendanceChanges: boolean;
  selections: Record<string, AttendanceStatus | ''>;
  youth: AttendanceYouth[];
  isOpenRoster: boolean;
  attendanceLoading: boolean;
  attendanceUnavailable: boolean;
  controlsDisabled: boolean;
  submitDisabled: boolean;
  youthUnavailable: boolean;
  youthError: string | null;
  submitStatus: SubmitStatus;
  statusMessages: SubmitStatusMessages;
  toggleOpenAttendee: (youthId: string) => void;
  updateAttendanceStatus: (youthId: string, status: AttendanceStatus | '') => void;
  submit: (event?: BaseSyntheticEvent) => Promise<void>;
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
}: UseSessionAttendanceModalOptions): SessionAttendanceModalWorkflow {
  const { watch, getValues, setValue, handleSubmit, setError, formState } = useForm<SessionAttendanceDraft>({
    defaultValues: {
      selectedYouthIds: roster.map(member => member.youthId),
      selections: Object.fromEntries(roster.map(member => [member.youthId, member.status ?? ''])),
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const sessionTitle = session.title || `${session.program} session`;
  const { selectedYouthIds, selections } = watch();

  const isOpenRoster = !session.enrollmentRequired;
  const isFormLocked = submitStatus === 'submitting' || submitStatus === 'success';

  const youthQuery = useQuery<AttendanceYouth[]>({
    queryKey: [...SESSION_QUERY_KEY, 'attendance-youth'],
    queryFn: ({ signal }) => getAttendanceYouth({ signal }),
    enabled: isOpenRoster,
  });
  const attendanceUnavailable = isOpenRoster && Boolean(youthQuery.error);
  const attendanceLoading = isOpenRoster && youthQuery.isLoading;
  const controlsDisabled = isFormLocked || attendanceLoading || attendanceUnavailable;

  let youth: AttendanceYouth[] = [];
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

  let hasAttendanceChanges = false;
  if (isOpenRoster) {
    const savedYouthIds = new Set(roster.map(member => member.youthId));
    hasAttendanceChanges = selectedYouthIds.length !== savedYouthIds.size
      || selectedYouthIds.some(youthId => !savedYouthIds.has(youthId));
  }
  const noOpenAttendanceChanges = isOpenRoster && !hasAttendanceChanges;
  const emptyEnrolledRoster = !isOpenRoster && roster.length === 0;
  const submitDisabled = controlsDisabled || noOpenAttendanceChanges || emptyEnrolledRoster;

  /**
   * Checks or unchecks an available youth in an editable open-session draft.
   * @param youthId - ID from the available youth list, including saved attendees.
   * @example Toggling a saved attendee off removes their ID from the next replacement.
   */
  const toggleOpenAttendee = (youthId: string) => {
    if (!isOpenRoster || controlsDisabled) return;

    if (!youth.some(profile => profile.id === youthId)) return;

    const ids = getValues('selectedYouthIds');
    setValue('selectedYouthIds', ids.includes(youthId)
      ? ids.filter(id => id !== youthId)
      : [...ids, youthId]);
  };

  /**
   * Changes a roster member's draft status while editing is available.
   * @param youthId - ID of the enrolled roster member being edited.
   * @param status - Attendance choice; an empty choice omits the member from the saved records.
   * @example Setting a member to 'absent' leaves the loaded roster record untouched.
   */
  const updateAttendanceStatus = (youthId: string, status: AttendanceStatus | '') => {
    if (controlsDisabled) return;

    setValue('selections', { ...getValues('selections'), [youthId]: status });
  };

  /**
   * Saves an eligible draft, then awaits page reconciliation before showing success.
   * Failed writes stay retryable; unchanged open rosters cannot submit.
   * @returns Resolves after saving and page reconciliation, or after recording a write failure.
   * @example An unchecked open roster saves [] only when it differs from saved attendance.
   */
  const submit = handleSubmit(async ({ selectedYouthIds, selections }) => {
    if (submitDisabled) {
      setError('root.submission', { type: 'blocked' });
      return;
    }

    const attendance: SessionAttendanceRecord[] = [];
    if (isOpenRoster) {
      for (const youthId of selectedYouthIds) {
        const savedMember = roster.find(member => member.youthId === youthId);
        attendance.push({
          youthId,
          status: 'present',
          notes: savedMember?.notes ?? null,
        });
      }
    } else {
      for (const member of roster) {
        const status = selections[member.youthId];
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
    roster,
    selectedYouthIds,
    hasAttendanceChanges,
    selections,
    youth,
    isOpenRoster,
    attendanceLoading,
    attendanceUnavailable,
    controlsDisabled,
    submitDisabled,
    youthUnavailable: attendanceUnavailable,
    youthError: isOpenRoster && youthQuery.error
      ? getErrorMessage(youthQuery.error, 'Could not load youth profiles')
      : null,
    submitStatus,
    statusMessages: {
      submitting: `Saving attendance for ${sessionTitle}...`,
      success: `Attendance successfully saved for ${sessionTitle}.`,
      error,
    },
    toggleOpenAttendee,
    updateAttendanceStatus,
    submit,
  };
}
