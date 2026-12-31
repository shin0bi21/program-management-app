import Dashboard from '../../../../../common/components/Dashboard/Dashboard';
import type { ProgramTableRow } from '../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import ManageEnrollmentsModal from '../ManageEnrollmentsModal/ManageEnrollmentsModal';
import ProgramAttendanceModal from '../ProgramAttendanceModal/ProgramAttendanceModal';
import useProgramOverviewData from './hooks/useProgramOverviewData';
import useRefreshProgramCycles from '../../hooks/data/useRefreshProgramCycles';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';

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
    return <Dashboard title={`${program.title} Overview`}
      emptyMessage="Youth enrollment and attendance apply to youth programs." />;
  }

  let emptyMessage: string | undefined;
  if (!program) emptyMessage = 'Select a program to view its overview.';
  else if (!currentCycle) emptyMessage = 'No current cycle for this program.';

  return (
    <Dashboard
      title={program ? `${program.title} Overview` : 'Program Overview'}
      loading={query.isLoading}
      loadingLabel="Loading program overview…"
      error={{ message: 'Program overview unavailable', cause: query.error, retry: query.refetch }}
      emptyMessage={emptyMessage}
      details={[
        { label: 'Cycle', value: currentCycle?.cycle },
        enrolled
          ? { label: 'Enrollment', value: currentCycle?.enrolledCount }
          : { label: 'Youth attended', value: currentCycle?.uniqueAttendeeCount },
        {
          label: 'Average attendance',
          value: currentCycle && currentCycle.averageAttendance !== null ? `${currentCycle.averageAttendance}%` : null,
        },
      ]}
      actions={[
        canManageEnrollments && enrolled && {
          label: 'Manage Enrollments',
          disabled: !currentCycle,
          onClick: () => {
            if (currentCycle) openModal(ManageEnrollmentsModal, { assignment: currentCycle, onSaved: refreshProgramCycles });
          },
        },
        canViewYouthReport && {
          label: 'Attendance Report',
          disabled: !currentCycle || !enrolled,
          onClick: () => { if (currentCycle) openModal(ProgramAttendanceModal, { programCycle: currentCycle }); },
        },
      ]}
    />
  );
}
