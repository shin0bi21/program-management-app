import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { ProgramCycleAssignment, ProgramFilters, ProgramTableRow } from '../../types';
import useProgramTableData from './hooks/useProgramTableData';
import useProgramTable, { type UseProgramTableOptions } from './hooks/useProgramTable';

interface ProgramTableProps {
  assignments: {
    assignments: readonly Pick<ProgramCycleAssignment, 'programId' | 'state'>[];
    loading: boolean;
    error: string;
    refresh: () => void;
  };
  queryKey: readonly unknown[];
  filters: ProgramFilters;
  canWrite: boolean;
  actions: UseProgramTableOptions['actions'];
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
  actions,
  selectedProgramId,
  onProgramSelect,
}: ProgramTableProps) {
  const query = useProgramTableData(queryKey, filters);
  const columns = useProgramTable({ actions, canWrite, status: assignments });

  usePageMessageReporter(
    undefined,
    assignments.error,
    { label: 'Retry', onClick: assignments.refresh },
  );

  return <Table
    label="Programs"
    columns={columns}
    query={query}
    selectedKey={selectedProgramId}
    onRowSelect={onProgramSelect}
  />;
}
