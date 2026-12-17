import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { ProgramFilters } from '../../types';
import type { ProgramTableRow } from '../../../../../../../backend/src/contracts/programming/programs/program.schemas';
import useProgramTableData from './hooks/useProgramTableData';
import useProgramTable, { type UseProgramTableOptions } from './hooks/useProgramTable';
import type { useProgramCycleAssignments } from '../../hooks/data/useProgramCycleAssignments';

interface ProgramTableProps {
  assignments: ReturnType<typeof useProgramCycleAssignments>;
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
