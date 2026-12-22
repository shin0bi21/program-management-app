import type { ReactNode } from 'react';
import Button from '../../../../../../common/components/Button/Button';
import { Dashboard } from '../../../../../../common/components/Dashboard/Dashboard';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionRosterMember } from '../../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import useSessionRoster from '../../../hooks/data/useSessionRoster';
import MessageOverlay from '../../../../../../common/components/MessageOverlay/MessageOverlay';

interface SessionAttendanceDashboardProps {
  queryKey: readonly unknown[];
  session: Session | null;
  canWrite: boolean;
  onManage: (session: Session, roster: SessionRosterMember[]) => void;
}

/**
 * Loads attendance for the selected session and supplies that roster to its Manage action.
 * @param props - Query prefix, selected session, write access, and loaded-roster callback.
 * @example <SessionAttendanceDashboard queryKey={['sessions']} session={session} canWrite onManage={openAttendance} />
 */
export default function SessionAttendanceDashboard({
  queryKey,
  session,
  canWrite,
  onManage,
}: SessionAttendanceDashboardProps) {
  const query = useSessionRoster(session?.id, queryKey);
  const summary = session && query.data ? getAttendanceSummary(query.data, session.enrollmentRequired) : null;
  let content: ReactNode;
  if (session) {
    if (query.error) {
      content = <MessageOverlay inline messages={[{
        message: 'Session attendance unavailable',
        action: { label: 'Retry', onClick: query.refetch },
      }]} />;
    } else if (query.data) {
      content = <p className={summary ? undefined : 'empty'}>{summary ?? 'No attendance.'}</p>;
    }
  }

  return <Dashboard
    title="Attendance"
    loading={session !== null && query.isLoading}
    loadingLabel="Loading attendance…"
    emptyMessage="No session selected."
    action={canWrite ? <Button
      size="sm"
      variant="secondary"
      disabled={!session || !query.data || query.isLoading || Boolean(query.error)}
      aria-label="Manage attendance"
      onClick={() => { if (session && query.data) onManage(session, query.data); }}
    >Manage</Button> : undefined}
  >
    {content}
  </Dashboard>;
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
