import { useState, type ReactElement } from 'react';
import { getErrorMessage } from '../../../http/errors';
import { useAuth } from '../../../auth/authContext';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import Button from '../../../common/components/Button/Button';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import { type PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import type { Program } from './types';
import type { ProgramFilters } from './api/programs.api';
import CycleModal from './components/CycleModal/CycleModal';
import CycleTable from './components/CycleTable/CycleTable';
import ProgramTable from './components/ProgramTable/ProgramTable';
import ProgramCyclesModal from './components/ProgramCyclesModal/ProgramCyclesModal';
import ProgramModal from './components/ProgramModal/ProgramModal';
import ProgramOverviewDashboardCard from './components/ProgramOverviewDashboardCard/ProgramOverviewDashboardCard';
import useProgramsActions from './hooks/actions/useProgramsActions';
import useProgramsData from './hooks/data/useProgramsData';
import useProgramsModals from './hooks/useProgramsModals';

const PROGRAM_TABLE_QUERY_KEY = ['programs', 'table'] as const;
const PROGRAM_FILTERS: ProgramFilters = { assignedOnly: true };

/**
 * Composes shared choices, table queries, and the selected program overview.
 * @example <Programs /> // program management route
 */
export default function Programs(): ReactElement {
  const [cycleTableError, setCycleTableError] = useState<PageMessageValue>(null);
  const [tableError, setTableError] = useState<PageMessageValue>(null);
  const [assignmentsError, setAssignmentsError] = useState<PageMessageValue>(null);
  const { permissions } = useAuth();
  const canWritePrograms = permissions.includes('write:programs');
  const canManageRoster = permissions.includes('write:enrollments') && permissions.includes('read:youth_profiles');
  const canViewYouthReport = permissions.includes('read:attendance') && permissions.includes('read:sessions');

  // Reference data and assignments.
  const { programData, cycleData, assignments } = useProgramsData(canWritePrograms);

  const [selectedProgram, setSelectedProgram] = useState<Program | null>(null);
  const actions = useProgramsActions({
    programTableQueryKey: PROGRAM_TABLE_QUERY_KEY,
    onProgramSynced: program => setSelectedProgram(current => current?.id === program.id ? program : current),
  });

  const modals = useProgramsModals();
  const [cyclesOpen, setCyclesOpen] = useState(false);

  // Page messages.
  const programError = programData.error ? getErrorMessage(programData.error, 'Could not load programs') : '';
  const cycleError = cycleData.error ? getErrorMessage(cycleData.error, 'Could not load cycles') : '';
  const retryPrograms = async () => { await programData.refetch(); };
  const retryCycles = async () => { await cycleData.refetch(); };
  const pageMessages: PageMessageValue[] = [
    tableError,
    cycleTableError,
    programError ? { message: programError, action: { label: 'Retry', onClick: retryPrograms } } : null,
    cycleError ? { message: cycleError, action: { label: 'Retry', onClick: retryCycles } } : null,
    assignmentsError,
  ];

  // Dashboard.
  const dashboard = (
    <ProgramOverviewDashboardCard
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
      onEdit={modals.program.open}
      onManageCycles={modals.assignments.open}
      queryKey={PROGRAM_TABLE_QUERY_KEY}
      filters={PROGRAM_FILTERS}
      onMessageChange={setTableError}
      onAssignmentsMessageChange={setAssignmentsError}
      selectedProgramId={selectedProgram?.id}
      onProgramSelect={setSelectedProgram}
    />
  );

  // Actions and dialogs.
  const dialogs = canWritePrograms && (
    <>
      <CycleTable
        onEdit={modals.cycle.open}
        onDelete={actions.requestCycleDeletion}
        onMessageChange={setCycleTableError}
        isOpen={cyclesOpen && modals.cycle.target === undefined && !actions.confirmAction}
        enabled={cyclesOpen}
        onClose={() => setCyclesOpen(false)}
        onAdd={() => modals.cycle.open(null)}
      />

      <ProgramModal
        isOpen={modals.program.target !== undefined}
        program={modals.program.target ?? null}
        onClose={modals.program.close}
        onSaved={actions.syncProgram}
      />

      {modals.assignments.target && (
        <ProgramCyclesModal
          key={modals.assignments.target.id}
          program={modals.assignments.target}
          assignments={assignments.assignments}
          assignmentsReady={assignments.ready}
          assignmentsError={assignments.error}
          onRetryAssignments={assignments.refresh}
          cycles={cycleData.data ?? []}
          cyclesLoading={cycleData.isLoading}
          cyclesError={cycleError}
          onRetryCycles={retryCycles}
          onClose={modals.assignments.close}
        />
      )}

      <CycleModal
        isOpen={modals.cycle.target !== undefined}
        cycle={modals.cycle.target ?? null}
        assignments={assignments.assignments}
        assignmentsReady={assignments.ready}
        assignmentsError={assignments.error}
        onRetryAssignments={assignments.refresh}
        programs={programData.data ?? []}
        programsReady={!programData.isLoading && !programError}
        programsError={programError}
        onRetryPrograms={retryPrograms}
        onClose={modals.cycle.close}
        onSaved={actions.syncCycle}
      />

      <ConfirmModal
        action={actions.confirmAction}
        onClose={actions.closeConfirmation}
      />
    </>
  );

  const pageActions = canWritePrograms ? (
    <>
      <Button onClick={() => modals.program.open(null)}>+ Add Program</Button>
      <Button variant="secondary" onClick={() => setCyclesOpen(true)}>Manage Cycles</Button>
    </>
  ) : undefined;

  return <>
    <PageContainer
      className="programs-page"
      title="Programs"
      ariaLabel="Programs and overview"
      messages={pageMessages}
      dashboard={dashboard}
      table={body}
      actions={pageActions}
    />
    {dialogs}
  </>;
}
