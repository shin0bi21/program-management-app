import { useEffect, useState, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faPen } from '@fortawesome/free-solid-svg-icons';
import Button from '../../../../../common/components/Button/Button';
import { Dashboard } from '../../../../../common/components/Dashboard/Dashboard';
import ViewAttendanceModal from '../../../../../common/features/Attendance/ViewAttendanceModal';
import YouthAttendanceModal from '../../YouthAttendanceModal/YouthAttendanceModal';
import type { UseYouthAttendanceModalOptions } from '../../YouthAttendanceModal/hooks/useYouthAttendanceModal';
import type { YouthProfile } from '../../../../../../../backend/src/features/youth/contracts/youth.schemas';
import useYouthAttendanceData from './hooks/useYouthAttendanceData';
import './YouthAttendanceDashboard.css';

interface YouthAttendanceDashboardProps {
  queryKey: readonly unknown[];
  youthId: string | null;
  youth: YouthProfile | null;
  canManageAttendance: boolean;
  canManageSessionNotes: boolean;
  canViewReport: boolean;
  onSave: UseYouthAttendanceModalOptions['onSave'];
}

/**
 * Displays attendance grouped by program/cycle and opens the selected group's editor or report.
 * @param props - Youth query prefix shared with the page's attendance reconciliation, selected youth,
 *   action permissions and attendance save action.
 * @example <YouthAttendanceDashboard queryKey={YOUTH_QUERY_KEY} youthId={selectedProfileId} youth={selectedProfile} onSave={actions.saveAttendance} />
 */
export default function YouthAttendanceDashboard({ youthId, ...props }: YouthAttendanceDashboardProps) {
  return <AttendanceDashboardContent key={youthId} youthId={youthId} {...props} />;
}

/**
 * Owns the selected youth's attendance interactions; changing youth unmounts their targets.
 * @param props - Selected youth and available attendance actions.
 * @example <AttendanceDashboardContent youthId={youth.id} youth={youth} />
 */
function AttendanceDashboardContent({ queryKey, youthId, youth, canManageAttendance, canManageSessionNotes, canViewReport, onSave }: YouthAttendanceDashboardProps) {
  const { attendance, loading, error, retry } = useYouthAttendanceData(queryKey, youthId);
  const [target, setTarget] = useState<{ type: 'edit' | 'report'; programId: string; cycleId: string } | null>(null);
  const selectedGroup = attendance?.groups.find(group => group.programCycle.programId === target?.programId
    && group.programCycle.cycleId === target?.cycleId);
  useEffect(() => {
    if (target && !selectedGroup) setTarget(null);
  }, [target, selectedGroup]);

  let content: ReactNode = null;
  if (error) {
    content = <div role="alert">
      <p>{error}</p>
      <Button size="sm" onClick={() => { void retry(); }}>Retry</Button>
    </div>;
  } else if (attendance?.groups.length) {
    content = attendance.groups.map(group => {
      const { programCycle } = group;
      const participant = group.youth.find(person => person.id === youthId);
      return <div className="attendance-dashboard__cohort" key={`${programCycle.programId}:${programCycle.cycleId}`}>
        <div className="attendance-dashboard__cohort-header">
          <span>{programCycle.program} · {programCycle.cycle}</span>
          <div className="attendance-dashboard__actions">
            {canViewReport && <Button size="sm" variant="ghost" className="attendance-dashboard__view"
              aria-label={`View attendance report for ${programCycle.program} · ${programCycle.cycle}`}
              disabled={!youth} onClick={() => setTarget({ type: 'report', programId: programCycle.programId, cycleId: programCycle.cycleId })}>
              <FontAwesomeIcon icon={faEye} />
            </Button>}
            {canManageAttendance && <Button size="sm" variant="ghost" className="attendance-dashboard__manage"
              aria-label={`Manage attendance for ${programCycle.program} · ${programCycle.cycle}`}
              disabled={!youth} onClick={() => setTarget({ type: 'edit', programId: programCycle.programId, cycleId: programCycle.cycleId })}>
              <FontAwesomeIcon icon={faPen} />
            </Button>}
          </div>
        </div>
        <p className="attendance-dashboard__breakdown">Present {participant?.presentCount}<span aria-hidden="true"> · </span>
          Late {participant?.lateCount}<span aria-hidden="true"> · </span>Absent {participant?.absentCount}</p>
      </div>;
    });
  }

  /** Unmounts the selected editor or report. @example close() */
  const close = () => setTarget(null);

  return <>
    <Dashboard title="Attendance" loading={loading} loadingLabel="Loading attendance…"
      emptyMessage={youthId ? 'No attendance available.' : 'Select a row to view attendance.'}>
      {content}
    </Dashboard>
    {target?.type === 'edit' && selectedGroup && youth && <YouthAttendanceModal
      youth={youth} attendance={selectedGroup} refresh={retry} canManageSessionNotes={canManageSessionNotes} onClose={close} onSave={onSave} />}
    {target?.type === 'report' && selectedGroup && <ViewAttendanceModal data={selectedGroup} onClose={close} />}
  </>;
}
