import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faPen } from '@fortawesome/free-solid-svg-icons';
import Button from '../../../../../common/components/Button/Button';
import { Dashboard } from '../../../../../common/components/Dashboard/Dashboard';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import ViewAttendanceModal from '../../../../../common/features/Attendance/components/ViewAttendanceModal/ViewAttendanceModal';
import YouthAttendanceModal, { type YouthAttendanceModalProps } from '../../YouthAttendanceModal/YouthAttendanceModal';
import type { YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import useYouthAttendanceData from './hooks/useYouthAttendanceData';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import './YouthAttendanceDashboard.css';

interface YouthAttendanceDashboardProps {
  queryKey: readonly unknown[];
  youthId: string | null;
  youth: YouthProfile | null;
  canManageAttendance: boolean;
  canManageSessionNotes: boolean;
  canViewReport: boolean;
  onSave: YouthAttendanceModalProps['onSave'];
}

/**
 * Displays attendance grouped by program/cycle and opens the selected group's editor or report.
 * @param props - Youth query prefix shared with the page's attendance reconciliation, selected youth,
 *   action permissions and attendance save action.
 * @example <YouthAttendanceDashboard queryKey={YOUTH_QUERY_KEY} youthId={selectedProfileId} youth={selectedProfile} onSave={actions.saveAttendance} />
 */
export default function YouthAttendanceDashboard({ queryKey, youthId, youth, canManageAttendance, canManageSessionNotes, canViewReport, onSave }: YouthAttendanceDashboardProps) {
  const { attendance, loading, error, retry } = useYouthAttendanceData(queryKey, youthId);
  const openModal = useOpenModal(youthId ?? undefined);

  let content: ReactNode = null;
  if (error) {
    content = <MessageOverlay inline messages={[{
      message: 'Attendance unavailable',
      action: { label: 'Retry', onClick: () => { void retry(); } },
    }]} />;
  } else if (attendance?.groups.length) {
    content = attendance.groups.map(group => {
      const { programCycle } = group;
      const { cycleId, cycle } = programCycle;
      const assignment = cycleId && cycle ? { ...programCycle, cycleId, cycle } : undefined;
      const participant = group.youth.find(person => person.id === youthId);
      return <div className="cohort" key={`${programCycle.programId}:${programCycle.cycleId}`}>
        <div className="cohort-header">
          <span>{programCycle.program} · {programCycle.cycle ?? 'Outside assigned cycle dates'}</span>
          <div className="actions">
            {canViewReport && assignment && <Button size="icon" variant="ghost"
              aria-label={`View attendance report for ${programCycle.program} · ${programCycle.cycle}`}
              disabled={!youth} onClick={() => openModal(ViewAttendanceModal, { attendance: { ...group, programCycle: assignment } })}>
              <FontAwesomeIcon icon={faEye} />
            </Button>}
            {canManageAttendance && assignment && <Button size="icon" variant="ghost"
              aria-label={`Manage attendance for ${programCycle.program} · ${programCycle.cycle}`}
              disabled={!youth} onClick={() => {
                if (youth) openModal(YouthAttendanceModal, { queryKey, youth, programCycle: assignment, canManageSessionNotes, onSave });
              }}>
              <FontAwesomeIcon icon={faPen} />
            </Button>}
          </div>
        </div>
        <p className="breakdown">Present {participant?.presentCount}<span aria-hidden="true"> · </span>
          Late {participant?.lateCount}<span aria-hidden="true"> · </span>Absent {participant?.absentCount}</p>
      </div>;
    });
  }

  return <Dashboard className="youth-attendance" title="Attendance" loading={loading} loadingLabel="Loading attendance…"
    emptyMessage={youthId ? 'No attendance available.' : 'Select a row to view attendance.'}>
    {content}
  </Dashboard>;
}
