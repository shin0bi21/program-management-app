import { useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getAttendance } from '../../../../../common/features/Attendance/api/attendance.api';
import { getErrorMessage } from '../../../../../http/errors';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import Button from '../../../../../common/components/Button/Button';
import { Dashboard, DashboardLoading } from '../../../../../common/components/Dashboard/Dashboard';
import type { ProgramCycleAssignment, ProgramCycleKey } from '../../../../../../../backend/src/features/programming/programs/contracts/programCycle.schemas';
import type { ProgramTableRow } from '../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import { useProgramCycleAssignments } from '../../hooks/data/useProgramCycleAssignments';
import { syncProgramCycleAssignmentChanges } from '../../hooks/actions/programCycleAssignmentCache';
import { setProgramRoster } from '../../api/programCycleAssignments.api';
import ManageRosterModal from '../ManageRosterModal/ManageRosterModal';
import ViewAttendanceModal from '../../../../../common/features/Attendance/ViewAttendanceModal';
import './ProgramOverviewDashboard.css';

interface ProgramOverviewDashboardProps {
  program: ProgramTableRow | null;
  canManageRoster: boolean;
  canViewYouthReport: boolean;
}

/**
 * Loads the selected program's summaries and resolves roster/report targets from that query.
 * @param props - Selected program context and permissions.
 * @example <ProgramOverviewDashboard program={selectedProgram} {...permissions} />
 */
export default function ProgramOverviewDashboard({
  program,
  canManageRoster,
  canViewYouthReport,
}: ProgramOverviewDashboardProps) {
  const queryClient = useQueryClient();
  const youthProgram = program?.type === 'youth' ? program : null;
  const programId = youthProgram?.id;
  const query = useProgramCycleAssignments(programId, Boolean(programId));
  const [rosterTarget, setRosterTarget] = useState<ProgramCycleKey | null>(null);
  const [reportTarget, setReportTarget] = useState<ProgramCycleKey | null>(null);
  const rosterAssignment = query.assignments.find(assignment => assignment.programId === programId
    && assignment.programId === rosterTarget?.programId && assignment.cycleId === rosterTarget?.cycleId);
  const reportAssignment = query.assignments.find(assignment => assignment.programId === programId
    && assignment.programId === reportTarget?.programId && assignment.cycleId === reportTarget?.cycleId);
  const roster = youthProgram && canManageRoster && rosterAssignment?.enrollmentRequired ? rosterAssignment : null;
  const report = youthProgram && canViewYouthReport && reportAssignment?.enrollmentRequired ? reportAssignment : null;
  const error = youthProgram ? query.error || null : null;

  useEffect(() => {
    setRosterTarget(null);
    setReportTarget(null);
  }, [programId]);
  useEffect(() => {
    if (rosterTarget && !roster) setRosterTarget(null);
    if (reportTarget && !report) setReportTarget(null);
  }, [report, reportTarget, roster, rosterTarget]);

  /**
   * Saves a program cycle's complete roster and reconciles the saved enrollments into every affected list.
   * @example await saveRoster(programCycle, ['youth-1']) // enrolls only youth-1
   */
  const saveRoster = async (programCycle: ProgramCycleAssignment, youthIds: string[]) => {
    const saved = await setProgramRoster(programCycle, { youthIds });
    syncProgramCycleAssignmentChanges(queryClient, {
      updatedProgramCycles: [saved.programCycle],
      updatedYouth: saved.updatedYouth,
      removedProgramCycles: [],
    });
  };

  const loading = Boolean(youthProgram) && query.loading;
  const assignments = youthProgram ? query.assignments : [];
  const currentAssignment = assignments
    .filter(assignment => assignment.status === 'active')
    .sort((left, right) => right.startsOn.localeCompare(left.startsOn) || left.cycleId.localeCompare(right.cycleId))[0];

  const assignment = youthProgram && !error && !loading ? currentAssignment : undefined;
  const attendanceQuery = useQuery({
    queryKey: ['programs', 'cycle-attendance', programId, assignment?.cycleId],
    queryFn: ({ signal }) => getAttendance(assignment!, { signal }),
    enabled: Boolean(canViewYouthReport && assignment),
  });
  const attendance = attendanceQuery.data?.groups.find(group => group.programCycle.programId === programId
    && group.programCycle.cycleId === assignment?.cycleId);
  const reportError = attendanceQuery.error ? getErrorMessage(attendanceQuery.error, 'Could not load attendance report data.') : null;

  if (program?.type === 'internal') {
    return <Dashboard title={`${program.title} Overview`} className="program-overview-dashboard">
      <p className="dashboard__empty">Youth enrollment and attendance apply to youth programs.</p>
    </Dashboard>;
  }

  const enrolled = (assignment?.enrollmentRequired ?? program?.enrollmentRequired) !== false;
  const cycle = assignment?.cycle;
  let title = 'Program Overview';
  if (program) {
    const cycleSuffix = cycle ? ` - ${cycle}` : '';
    title = `${program.title}${cycleSuffix} Overview`;
  }
  const attendanceLoading = loading || Boolean(assignment && canViewYouthReport && attendanceQuery.isLoading);
  let enrollmentValue: ReactNode = '—';
  let attendanceValue: ReactNode = '—';
  if (loading) {
    enrollmentValue = <DashboardLoading label="Loading program rosters…" />;
  } else if (assignment) {
    enrollmentValue = enrolled ? assignment.enrolledCount : assignment.uniqueAttendeeCount;
  }
  if (attendanceLoading) {
    attendanceValue = <DashboardLoading label="Loading average attendance…" />;
  } else if (assignment && canViewYouthReport && attendance?.averageAttendance != null) {
    attendanceValue = `${attendance.averageAttendance}%`;
  }
  let message: ReactNode;
  if (error) {
    message = <MessageOverlay inline messages={[{
      message: 'Program rosters unavailable',
      details: error,
      action: { label: 'Retry', onClick: query.refresh },
    }]} />;
  } else if (reportError) {
    message = <MessageOverlay inline messages={[{
      message: 'Attendance report unavailable',
      details: reportError,
      action: { label: 'Retry', onClick: attendanceQuery.refetch },
    }]} />;
  } else if (!program) {
    message = <p className="dashboard__empty">Select a program to view its current cycle.</p>;
  } else if (!loading && !assignment) {
    message = <p className="dashboard__empty">No current cycle for this program.</p>;
  }

  return <>
    <Dashboard
      title={title}
      className="program-overview-dashboard"
      action={<div className="program-dashboard__actions">
        {canManageRoster && enrolled && <Button
          size="sm" variant="secondary" disabled={!assignment}
          onClick={() => { if (assignment) setRosterTarget({ programId: assignment.programId, cycleId: assignment.cycleId }); }}
        >Manage Roster</Button>}
        {canViewYouthReport && <Button
          size="sm" variant="secondary" disabled={!assignment || !enrolled || !attendance}
          onClick={() => { if (assignment) setReportTarget({ programId: assignment.programId, cycleId: assignment.cycleId }); }}
        >Attendance Report</Button>}
      </div>}
    >
      <section aria-label={assignment ? assignment.cycle : 'Program metrics'} className="program-dashboard__cohort">
        <dl className="program-dashboard__metrics" aria-busy={loading}>
          <div><dt>{enrolled ? 'Enrollment' : 'Youth attended'}</dt><dd>{enrollmentValue}</dd></div>
          <div><dt>Average attendance</dt><dd>{attendanceValue}</dd></div>
        </dl>
        {message}
      </section>
    </Dashboard>

    {canManageRoster && roster && (
      <ManageRosterModal
        key={`${roster.programId}:${roster.cycleId}`}
        assignment={roster}
        onClose={() => setRosterTarget(null)}
        onSave={youthIds => saveRoster(roster, youthIds)}
      />
    )}
    {report && attendance
      && report.cycleId === attendance.programCycle.cycleId && (
      <ViewAttendanceModal
        data={attendance}
        onClose={() => setReportTarget(null)}
      />
    )}
  </>;
}
