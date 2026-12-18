import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { ProgramScope } from '../../../../../../../backend/src/common/contracts/programScope.schemas';
import { programSortKeySchema, type ProgramSortKey, type ProgramTableRow } from '../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import useProgramTableData from './hooks/useProgramTableData';
import useProgramTable, { type UseProgramTableOptions } from './hooks/useProgramTable';
import type { useProgramCycleAssignments } from '../../hooks/data/useProgramCycleAssignments';

interface ProgramTableProps {
  assignments: ReturnType<typeof useProgramCycleAssignments>;
  queryKey: readonly unknown[];
  scope: ProgramScope | undefined;
  preferences: ReturnType<typeof useTablePreferences<ProgramSortKey>>;
  canWrite: boolean;
  actions: UseProgramTableOptions['actions'];
  selectedProgramId: string | undefined;
  onProgramSelect: (program: ProgramTableRow) => void;
}

/**
 * Displays component-owned program rows with page-supplied assignment statuses.
 * @param props - Applied scope, table preferences, selection, edit actions, and assignment status state.
 * @example <ProgramTable {...tableProps} />
 */
export default function ProgramTable({
  assignments,
  queryKey,
  scope,
  preferences,
  canWrite,
  actions,
  selectedProgramId,
  onProgramSelect,
}: ProgramTableProps) {
  const query = useProgramTableData(queryKey, scope, preferences.sorting);
  const columns = useProgramTable({ actions, canWrite, status: assignments });

  usePageMessageReporter(
    undefined,
    assignments.error,
    { label: 'Retry', onClick: assignments.refresh },
  );

  return <Table
    enableColumnResizing
    label="Programs"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    query={query}
    selectedKey={selectedProgramId}
    onRowSelect={onProgramSelect}
    sorting={preferences.sorting}
    sortableColumns={programSortKeySchema.options}
    onSortingChange={preferences.setSorting}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
  />;
}
