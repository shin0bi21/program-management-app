import { useQueryClient } from '@tanstack/react-query';

import Dashboard from '../../../../../../common/components/Dashboard/Dashboard';
import useOpenModal from '../../../../../../common/components/Modal/hooks/useOpenModal';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionRosterMember } from '../../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import SessionAttendanceModal from '../../SessionAttendanceModal/SessionAttendanceModal';
import useSessionRoster from '../../../hooks/data/useSessionRoster';

interface SessionAttendanceDashboardProps {
  queryKey: readonly unknown[];
  session: Session | null;
}

/**
 * Loads attendance for the selected session and opens its editor.
 * @param props - Query prefix and selected session.
 * @example <SessionAttendanceDashboard queryKey={['sessions']} session={session} />
 */
export default function SessionAttendanceDashboard({ queryKey, session }: SessionAttendanceDashboardProps) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal(session?.id);
  const query = useSessionRoster(session?.id, queryKey);
  const summary = session && query.data ? getAttendanceSummary(query.data, session.enrollmentRequired) : null;

  /** Opens the attendance editor with the loaded roster. */
  function openAttendance() {
    if (!session || !query.data) return;

    openModal(SessionAttendanceModal, {
      session,
      roster: query.data,
      // Wait for the saved marks, so reopening the editor cannot start from the old ones.
      onSaved: () => queryClient.invalidateQueries({ queryKey: [...queryKey, session.id, 'roster'] }),
    });
  }

  return <Dashboard
    title="Attendance"
    loading={query.isLoading}
    loadingLabel="Loading attendance…"
    error={{ message: 'Session attendance unavailable', cause: query.error, retry: query.refetch }}
    emptyMessage={session ? undefined : 'Select a session to view attendance.'}
    details={[{ label: 'Attendance', value: summary }]}
    actions={[{
      label: 'Manage',
      ariaLabel: 'Manage attendance',
      disabled: !session || !query.data || query.isLoading || Boolean(query.error),
      onClick: openAttendance,
    }]}
  />;
}

/**
 * Shows attended/roster counts for enrolled sessions and check-ins for open ones, once someone is marked.
 * @param roster - Loaded session attendees and their recorded statuses.
 * @param enrollmentRequired - Whether to count the full roster, including unmarked members.
 * @example An enrolled session with 4 attendees and 6 roster members returns '4/6'.
 */
function getAttendanceSummary(roster: readonly SessionRosterMember[], enrollmentRequired: boolean) {
  const marked = roster.filter(member => member.status !== null);
  if (!marked.length) return 'Not recorded';
  if (!enrollmentRequired) return `${marked.length} check-ins`;

  const attended = marked.filter(member => member.status === 'present' || member.status === 'late');
  return `${attended.length}/${roster.length}`;
}
