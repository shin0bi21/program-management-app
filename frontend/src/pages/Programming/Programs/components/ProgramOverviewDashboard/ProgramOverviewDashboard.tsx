import Button from '../../../../../common/components/Button/Button';
import Dashboard from '../../../../../common/components/Dashboard/Dashboard';
import type { ProgramTableRow } from '../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import ManageEnrollmentsModal from '../ManageEnrollmentsModal/ManageEnrollmentsModal';
import ProgramAttendanceModal from '../ProgramAttendanceModal/ProgramAttendanceModal';
import useProgramOverviewData from './hooks/useProgramOverviewData';
import useRefreshProgramCycles from '../../hooks/data/useRefreshProgramCycles';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import './ProgramOverviewDashboard.css';

interface ProgramOverviewDashboardProps {
  program: ProgramTableRow | null;
  canManageEnrollments: boolean;
  canViewYouthReport: boolean;
}

/**
 * Displays the selected program's current cycle and opens its enrollments or attendance report.
 * @param props - Selected program, or null when no row is selected, and the user's permissions.
 * @example <ProgramOverviewDashboard program={selectedProgram} {...permissions} />
 */
export default function ProgramOverviewDashboard({
  program,
  canManageEnrollments,
  canViewYouthReport,
}: ProgramOverviewDashboardProps) {
  const query = useProgramOverviewData(program?.type === 'youth' ? program.id : null);
  const currentCycle = query.data?.currentCycle;
  const enrolled = (currentCycle?.enrollmentRequired ?? program?.enrollmentRequired) !== false;
  const openModal = useOpenModal(program?.id);
  const refreshProgramCycles = useRefreshProgramCycles();

  if (program?.type === 'internal') {
    return <Dashboard className="program-overview" title={`${program.title} Overview`}
      emptyMessage="Youth enrollment and attendance apply to youth programs." />;
  }

  let title = 'Program Overview';
  if (program) {
    const cycleSuffix = currentCycle ? ` - ${currentCycle.cycle}` : '';
    title = `${program.title}${cycleSuffix} Overview`;
  }

  return (
    <Dashboard
      title={title}
      className="program-overview"
      loading={query.isLoading}
      loadingLabel="Loading program overview…"
      error={{ message: 'Program overview unavailable', cause: query.error, retry: query.refetch }}
      emptyMessage={program ? 'No current cycle for this program.' : 'Select a program to view its overview.'}
      action={<div className="actions">
        {canManageEnrollments && enrolled && <Button
          size="sm" variant="secondary" disabled={!currentCycle}
          onClick={() => {
            if (currentCycle) openModal(ManageEnrollmentsModal, { assignment: currentCycle, onSaved: refreshProgramCycles });
          }}
        >Manage Enrollments</Button>}
        {canViewYouthReport && <Button
          size="sm" variant="secondary" disabled={!currentCycle || !enrolled}
          onClick={() => { if (currentCycle) openModal(ProgramAttendanceModal, { programCycle: currentCycle }); }}
        >Attendance Report</Button>}
      </div>}
    >
      {currentCycle ? <section aria-label={currentCycle.cycle} className="cohort">
        <dl className="metrics">
          <div>
            <dt>{enrolled ? 'Enrollment' : 'Youth attended'}</dt>
            <dd>{enrolled ? currentCycle.enrolledCount : currentCycle.uniqueAttendeeCount}</dd>
          </div>
          <div>
            <dt>Average attendance</dt>
            <dd>{currentCycle.averageAttendance !== null ? `${currentCycle.averageAttendance}%` : '—'}</dd>
          </div>
        </dl>
      </section> : undefined}
    </Dashboard>
  );
}
