import { useCallback, useState } from 'react';
import { getErrorMessage } from '../../../http/errors';
import { useAuth } from '../../../auth/authContext';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import useTablePreferences from '../../../common/features/Preferences/device/table/useTablePreferences';
import Button from '../../../common/components/Button/Button';
import type { PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import type { ProgramFilters } from './types';
import { programSortKeySchema, type Program, type ProgramTableRow } from '../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import ProgramTable from './components/ProgramTable/ProgramTable';
import ProgramCyclesModal from './components/ProgramCyclesModal/ProgramCyclesModal';
import ProgramModal from './components/ProgramModal/ProgramModal';
import ProgramOverviewDashboard from './components/ProgramOverviewDashboard/ProgramOverviewDashboard';
import useProgramsActions from './hooks/actions/useProgramsActions';
import useProgramsData from './hooks/data/useProgramsData';

const PROGRAM_TABLE_QUERY_KEY = ['programs', 'table'] as const;
const PROGRAM_FILTERS: ProgramFilters = { assignedOnly: true };

/**
 * Composes shared choices, table queries, and the selected program overview.
 * @example <Programs /> // program management route
 */
export default function Programs() {
  const { permissions } = useAuth();
  const canWritePrograms = permissions.includes('write:programs');
  const canManageRoster = permissions.includes('write:enrollments') && permissions.includes('read:youth_profiles');
  const canViewYouthReport = permissions.includes('read:attendance') && permissions.includes('read:sessions');

  const { cycleData, assignments } = useProgramsData(canWritePrograms);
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

  // Page messages.
  const cycleError = cycleData.error ? getErrorMessage(cycleData.error, 'Could not load cycles') : '';
  const retryCycles = async () => { await cycleData.refetch(); };
  const pageMessages: PageMessageValue[] = [
    cycleError ? { message: cycleError, action: { label: 'Retry', onClick: retryCycles } } : null,
  ];

  // Dashboard.
  const dashboardContainer = (
    <ProgramOverviewDashboard
      program={selectedProgram}
      canManageRoster={canManageRoster}
      canViewYouthReport={canViewYouthReport}
    />
  );

  // Page body.
  const body = (
    <ProgramTable
      assignments={assignments}
      canWrite={canWritePrograms}
      actions={actions}
      queryKey={PROGRAM_TABLE_QUERY_KEY}
      filters={PROGRAM_FILTERS}
      preferences={tablePreferences}
      selectedProgramId={selectedProgram?.id}
      onProgramSelect={setSelectedProgram}
    />
  );

  // Actions and dialogs.
  const dialogs = canWritePrograms && (
    <>
      {actions.programModal.target && (
        <ProgramModal
          key={actions.programModal.target.mode === 'edit' ? actions.programModal.target.program.id : 'new'}
          target={actions.programModal.target}
          onClose={actions.programModal.close}
          onSave={actions.programModal.save}
        />
      )}

      {actions.assignmentsModal.target && (
        <ProgramCyclesModal
          key={actions.assignmentsModal.target.id}
          program={actions.assignmentsModal.target}
          assignments={assignments.assignments}
          assignmentsReady={assignments.ready}
          assignmentsError={assignments.error}
          onRetryAssignments={assignments.refresh}
          cycles={cycleData.data ?? []}
          cyclesLoading={cycleData.isLoading}
          cyclesError={cycleError}
          onRetryCycles={retryCycles}
          onSave={actions.assignmentsModal.save}
          onClose={actions.assignmentsModal.close}
        />
      )}
    </>
  );

  const pageActions = canWritePrograms ? <Button onClick={actions.addProgram}>+ Add Program</Button> : undefined;

  return <>
    <PageContainer
      title="Programs"
      ariaLabel="Programs and overview"
      messages={pageMessages}
      dashboardContainer={dashboardContainer}
      table={body}
      actions={pageActions}
    />
    {dialogs}
  </>;
}
