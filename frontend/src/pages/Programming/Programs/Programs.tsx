import { useAuth } from '../../../auth/session';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay from '../../../common/components/MessageOverlay/MessageOverlay';
import useTablePreferences from '../../../common/features/Preferences/device/table/useTablePreferences';
import { programSortKeySchema } from '../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import ProgramTable from './components/ProgramTable/ProgramTable';
import ProgramOverviewDashboard from './components/ProgramOverviewDashboard/ProgramOverviewDashboard';
import { useProgramCycleAssignments } from './hooks/data/useProgramCycleAssignments';
import useProgramSelection from './hooks/selection/useProgramSelection';

const PROGRAM_QUERY_KEY = ['programs'] as const;

/**
 * Composes shared choices, table queries, and the selected program overview.
 * @example <Programs /> // program management route
 */
export default function Programs() {
  const { permissions } = useAuth();
  const canWritePrograms = permissions.includes('write:programs');
  const canManageEnrollments = permissions.includes('read:enrollments') && permissions.includes('write:enrollments');
  const canViewYouthReport = permissions.includes('read:attendance');

  const tablePreferences = useTablePreferences({
    key: 'program-preferences',
    sortKeys: programSortKeySchema.options,
    defaultSorting: [{ id: 'title', desc: false }],
  });
  const assignments = useProgramCycleAssignments();

  // Selection.
  const selection = useProgramSelection();

  // Dashboard.
  const dashboardContainer = (
    <ProgramOverviewDashboard
      program={selection.selectedProgram}
      canManageEnrollments={canManageEnrollments}
      canViewYouthReport={canViewYouthReport}
    />
  );

  return <>
    <MessageOverlay messages={[assignments.error && {
      message: assignments.error,
      action: { label: 'Retry', onClick: assignments.refresh },
    }]} />
    <PageContainer
      title="Programs"
      ariaLabel="Programs and overview"
      dashboardContainer={dashboardContainer}
      table={<ProgramTable
        assignments={assignments}
        canWrite={canWritePrograms}
        queryKey={PROGRAM_QUERY_KEY}
        preferences={tablePreferences}
        selection={selection}
      />}
    />
  </>;
}
