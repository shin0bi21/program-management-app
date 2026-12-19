import { useCallback, useState } from 'react';
import { useAuth } from '../../../auth/authContext';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import useTablePreferences from '../../../common/features/Preferences/device/table/useTablePreferences';
import Button from '../../../common/components/Button/Button';
import { programSortKeySchema, type Program, type ProgramTableRow } from '../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import ProgramTable from './components/ProgramTable/ProgramTable';
import ProgramOverviewDashboard from './components/ProgramOverviewDashboard/ProgramOverviewDashboard';
import useProgramsActions from './hooks/actions/useProgramsActions';
import { useProgramCycleAssignments } from './hooks/data/useProgramCycleAssignments';

const PROGRAM_TABLE_QUERY_KEY = ['programs', 'table'] as const;

/**
 * Composes shared choices, table queries, and the selected program overview.
 * @example <Programs /> // program management route
 */
export default function Programs() {
  const { permissions } = useAuth();
  const canWritePrograms = permissions.includes('write:programs');
  const canManageRoster = permissions.includes('write:enrollments') && permissions.includes('read:youth_profiles');
  const canViewYouthReport = permissions.includes('read:attendance') && permissions.includes('read:sessions');

  const assignments = useProgramCycleAssignments(undefined, true, canWritePrograms);
  const tablePreferences = useTablePreferences({
    key: 'program-filters',
    tableKeys: programSortKeySchema.options,
    defaultSorting: { key: 'title', direction: 'asc' },
  });

  const [selectedProgram, setSelectedProgram] = useState<ProgramTableRow | null>(null);
  const syncSelectedProgram = useCallback(
    (program: Program) => setSelectedProgram(current => current?.id === program.id ? program : current),
    [],
  );
  const actions = useProgramsActions({
    programTableQueryKey: PROGRAM_TABLE_QUERY_KEY,
    onProgramSynced: syncSelectedProgram,
  });

  // Dashboard.
  const dashboardContainer = (
    <ProgramOverviewDashboard
      program={selectedProgram}
      canManageRoster={canManageRoster}
      onManageRoster={actions.manageRoster}
      canViewYouthReport={canViewYouthReport}
    />
  );

  return <PageContainer
    title="Programs"
    ariaLabel="Programs and overview"
    dashboardContainer={dashboardContainer}
    messages={[assignments.error && { message: assignments.error, action: { label: 'Retry', onClick: assignments.refresh } }]}
    table={<ProgramTable
      assignments={assignments}
      canWrite={canWritePrograms}
      actions={actions}
      queryKey={PROGRAM_TABLE_QUERY_KEY}
      scope="assigned"
      preferences={tablePreferences}
      selectedProgramId={selectedProgram?.id}
      onProgramSelect={setSelectedProgram}
    />}
    actions={canWritePrograms ? <Button onClick={actions.addProgram}>+ Add Program</Button> : undefined}
  />;
}
