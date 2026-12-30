import { useCallback, useState } from 'react';
import { useAuth } from '../../../auth/session';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay from '../../../common/components/MessageOverlay/MessageOverlay';
import Button from '../../../common/components/Button/Button';
import useTablePreferences from '../../../common/features/Preferences/device/table/useTablePreferences';
import type { Program } from '../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import { programSortKeySchema, type ProgramTableRow } from '../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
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
  const canManageEnrollments = permissions.includes('read:enrollments') && permissions.includes('write:enrollments');
  const canViewYouthReport = permissions.includes('read:attendance');

  const tablePreferences = useTablePreferences({
    key: 'program-preferences',
    sortKeys: programSortKeySchema.options,
    defaultSorting: [{ id: 'title', desc: false }],
  });
  const assignments = useProgramCycleAssignments(undefined, true);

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
      canManageEnrollments={canManageEnrollments}
      onManageEnrollments={actions.manageEnrollments}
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
        actions={actions}
        queryKey={PROGRAM_TABLE_QUERY_KEY}
        preferences={tablePreferences}
        selectedProgramId={selectedProgram?.id}
        onProgramSelect={setSelectedProgram}
      />}
      actions={canWritePrograms ? <Button onClick={actions.addProgram}>+ Add Program</Button> : undefined}
    />
  </>;
}
