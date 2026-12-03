import { useCallback, useState, type ReactElement } from 'react';
import { getErrorMessage } from '../../../http/errors';
import { useAuth } from '../../../auth/authContext';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import Button from '../../../common/components/Button/Button';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import type { PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import type { Program, ProgramFilters } from './types';
import CycleModal from './components/CycleModal/CycleModal';
import CycleTable from './components/CycleTable/CycleTable';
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
export default function Programs(): ReactElement {
  const { permissions } = useAuth();
  const canWritePrograms = permissions.includes('write:programs');
  const canManageRoster = permissions.includes('write:enrollments') && permissions.includes('read:youth_profiles');
  const canViewYouthReport = permissions.includes('read:attendance') && permissions.includes('read:sessions');

  // Reference data and assignments.
  const { programData, cycleData, assignments } = useProgramsData(canWritePrograms);

  const [selectedProgram, setSelectedProgram] = useState<Program | null>(null);
  const syncSelectedProgram = useCallback(
    (program: Program) => setSelectedProgram(current => current?.id === program.id ? program : current),
    [],
  );
  const actions = useProgramsActions({
    programTableQueryKey: PROGRAM_TABLE_QUERY_KEY,
    onProgramSynced: syncSelectedProgram,
  });

  const [cyclesOpen, setCyclesOpen] = useState(false);

  // Page messages.
  const programError = programData.error ? getErrorMessage(programData.error, 'Could not load programs') : '';
  const cycleError = cycleData.error ? getErrorMessage(cycleData.error, 'Could not load cycles') : '';
  const retryPrograms = async () => { await programData.refetch(); };
  const retryCycles = async () => { await cycleData.refetch(); };
  const pageMessages: PageMessageValue[] = [
    programError ? { message: programError, action: { label: 'Retry', onClick: retryPrograms } } : null,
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
      onEdit={actions.editProgram}
      onManageCycles={actions.manageProgramCycles}
      queryKey={PROGRAM_TABLE_QUERY_KEY}
      filters={PROGRAM_FILTERS}
      selectedProgramId={selectedProgram?.id}
      onProgramSelect={setSelectedProgram}
    />
  );

  // Actions and dialogs.
  const dialogs = canWritePrograms && (
    <>
      {cyclesOpen && (
        <CycleTable
          onEdit={actions.editCycle}
          onDelete={actions.deleteCycle}
          suspended={actions.cycleModal.target !== null || actions.confirmation.action !== null}
          onClose={() => setCyclesOpen(false)}
          onAdd={actions.addCycle}
        />
      )}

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

      {actions.cycleModal.target && (
        <CycleModal
          key={actions.cycleModal.target.mode === 'edit' ? actions.cycleModal.target.cycle.id : 'new'}
          target={actions.cycleModal.target}
          assignments={assignments.assignments}
          assignmentsReady={assignments.ready}
          assignmentsError={assignments.error}
          onRetryAssignments={assignments.refresh}
          programs={programData.data ?? []}
          programsReady={!programData.isLoading && !programError}
          programsError={programError}
          onRetryPrograms={retryPrograms}
          onClose={actions.cycleModal.close}
          onSave={actions.cycleModal.save}
        />
      )}

      <ConfirmModal
        action={actions.confirmation.action}
        onClose={actions.confirmation.close}
      />
    </>
  );

  const pageActions = canWritePrograms ? (
    <>
      <Button onClick={actions.addProgram}>+ Add Program</Button>
      <Button variant="secondary" onClick={() => setCyclesOpen(true)}>Manage Cycles</Button>
    </>
  ) : undefined;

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
