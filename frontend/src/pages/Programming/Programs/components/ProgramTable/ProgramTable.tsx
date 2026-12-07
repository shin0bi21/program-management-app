import type { ReactElement } from 'react';
import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { Program, ProgramCycleAssignmentsState, ProgramFilters, ProgramTableRow } from '../../types';
import useProgramTableData from './hooks/useProgramTableData';
import useProgramTable from './hooks/useProgramTable';

interface ProgramTableProps {
  assignments: ProgramCycleAssignmentsState;
  queryKey: readonly unknown[];
  filters: ProgramFilters;
  canWrite: boolean;
  onEdit: (program: Program) => void;
  onManageCycles: (program: Program) => void;
  selectedProgramId: string | undefined;
  onProgramSelect: (program: ProgramTableRow) => void;
}

/**
 * Displays component-owned program rows with page-supplied assignment statuses.
 * @param props - Applied scope, selection, edit actions, and assignment status state.
 * @example <ProgramTable {...tableProps} />
 */
export default function ProgramTable({
  assignments,
  queryKey,
  filters,
  canWrite,
  onEdit,
  onManageCycles,
  selectedProgramId,
  onProgramSelect,
}: ProgramTableProps): ReactElement {
  const query = useProgramTableData(queryKey, filters);
  const columns = useProgramTable({ onEdit, onManageCycles, canWrite, status: assignments });

  usePageMessageReporter(
    undefined,
    query.error || query.nextPageError,
    { label: 'Retry', onClick: query.nextPageError ? query.retryNextPage : query.retry },
    tableRefreshMessage(query.refreshNotice),
  );
  usePageMessageReporter(
    undefined,
    assignments.error,
    { label: 'Retry', onClick: assignments.refresh },
  );

  return <Table
    ariaLabel="Programs"
    columns={columns}
    data={query.rows}
    loading={query.loading}
    refreshing={query.refreshing}
    unavailable={query.error && !query.rows.length ? { title: 'Programs unavailable', onRetry: query.retry } : undefined}
    keyExtractor={program => program.id}
    selectedKey={selectedProgramId}
    onRowSelect={onProgramSelect}
    emptyMessage="No programs yet"
    hasNextPage={query.hasNextPage}
    loadingNextPage={query.loadingNextPage}
    nextPageUnavailable={query.nextPageError ? { onRetry: query.retryNextPage } : undefined}
    onLoadNextPage={query.loadNextPage}
  />;
}
