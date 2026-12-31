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
  canWrite: boolean;
}

/**
 * Loads attendance for the selected session and opens its editor.
 * @param props - Query prefix, selected session, and write access.
 * @example <SessionAttendanceDashboard queryKey={['sessions']} session={session} canWrite />
 */
export default function SessionAttendanceDashboard({
  queryKey,
  session,
  canWrite,
}: SessionAttendanceDashboardProps) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal(session?.id);
  const query = useSessionRoster(session?.id, queryKey);
  const summary = session && query.data ? getAttendanceSummary(query.data, session.enrollmentRequired) : null;

  let emptyMessage: string | undefined;
  if (!session) emptyMessage = 'Select a session to view attendance.';
  else if (!summary) emptyMessage = 'No attendance.';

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
    emptyMessage={emptyMessage}
    details={[{ label: 'Attendance', value: summary }]}
    actions={[canWrite && {
      label: 'Manage',
      ariaLabel: 'Manage attendance',
      disabled: !session || !query.data || query.isLoading || Boolean(query.error),
      onClick: openAttendance,
    }]}
  />;
}

/**
 * Shows attended/roster counts for enrolled sessions and recorded check-ins for open sessions.
 * Returns null for an empty roster or an open session without recorded check-ins.
 * @param roster - Loaded session attendees and their recorded statuses.
 * @param enrollmentRequired - Whether to count the full roster, including unmarked members.
 * @example An enrolled session with 4 attendees and 6 roster members returns '4/6'.
 */
function getAttendanceSummary(roster: readonly SessionRosterMember[], enrollmentRequired: boolean) {
  if (!roster.length) return null;
  if (!enrollmentRequired) {
    const marked = roster.filter(member => member.status !== null);
    return marked.length ? `${marked.length} check-ins` : null;
  }

  const attended = roster.filter(member => member.status === 'present' || member.status === 'late');
  return `${attended.length}/${roster.length}`;
}
