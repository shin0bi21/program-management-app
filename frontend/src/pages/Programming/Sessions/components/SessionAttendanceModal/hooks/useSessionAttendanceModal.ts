import { useController, useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';

import type { YouthReference } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { useYouthReferences } from '../../../../../../common/features/referenceData/hooks/useReferenceData';
import type { AttendanceStatus } from '../../../../../../../../backend/src/contracts/common/validation/programming';
import type { SetSessionAttendanceInput } from '../../../../../../../../backend/src/contracts/programming/sessions/session.schemas';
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
  onSave: (records: SetSessionAttendanceInput['records']) => Promise<void>;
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
  const form = useForm<SessionAttendanceDraft>({
    defaultValues: {
      youthIds: roster.map(member => member.youthId),
      statuses: Object.fromEntries(roster.map(member => [member.youthId, member.status ?? ''])),
    },
  });
  const { field: youthIdsField } = useController({ control: form.control, name: 'youthIds' });
  const sessionTitle = session.title || `${session.program} session`;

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
    form.setValue('statuses', { ...form.getValues('statuses'), [youthId]: status });
  };

  /**
   * Saves the draft's attendance records; the owner reconciles the page before success shows.
   * An unchecked open roster saves [], replacing its saved check-ins.
   */
  const save = useMutation({
    mutationFn: ({ youthIds, statuses }: SessionAttendanceDraft) => {
      const attendance: SetSessionAttendanceInput['records'] = [];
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
      return onSave(attendance);
    },
  });

  return {
    draft: form.watch(),
    youth,
    youthLoading,
    youthError,
    isOpenRoster,
    save,
    statusMessages: {
      pending: `Saving attendance for ${sessionTitle}...`,
      success: `Attendance successfully saved for ${sessionTitle}.`,
      error: 'Could not save attendance',
    },
    selectYouthIds: youthIdsField.onChange,
    selectStatus,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
