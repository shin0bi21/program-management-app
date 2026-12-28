import Table from '../../../../../common/components/Table/Table';
import type { ProgramScope } from '../../../../../../../backend/src/common/contracts/programScope.schemas';
import type { ProgramSortKey, ProgramTableRow } from '../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import useProgramTableData from './hooks/useProgramTableData';
import useProgramTable, { type UseProgramTableOptions } from './hooks/useProgramTable';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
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

  return <Table
    label="Programs"
    columns={columns}
    query={query}
    selectedKey={selectedProgramId}
    onRowSelect={onProgramSelect}
    state={preferences}
  />;
}
