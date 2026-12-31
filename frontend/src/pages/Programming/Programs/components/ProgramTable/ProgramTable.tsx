import Table from '../../../../../common/components/Table/Table';
import type { ProgramSortKey } from '../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import useProgramTableData from './hooks/useProgramTableData';
import useProgramTable, { type UseProgramTableOptions } from './hooks/useProgramTable';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type { useProgramCycleAssignments } from '../../hooks/data/useProgramCycleAssignments';
import type useProgramSelection from '../../hooks/selection/useProgramSelection';

interface ProgramTableProps extends Omit<UseProgramTableOptions, 'status'> {
  assignments: ReturnType<typeof useProgramCycleAssignments>;
  queryKey: readonly unknown[];
  preferences: ReturnType<typeof useTablePreferences<ProgramSortKey>>;
  selection: Pick<ReturnType<typeof useProgramSelection>, 'selectedProgramId' | 'selectProgram'>;
}

/**
 * Displays component-owned program rows with page-supplied assignment statuses.
 * @param props - Table preferences, selection, edit actions, and assignment status state.
 * @example <ProgramTable {...tableProps} />
 */
export default function ProgramTable({
  assignments,
  queryKey,
  preferences,
  canWrite,
  actions,
  selection,
}: ProgramTableProps) {
  const query = useProgramTableData(queryKey, preferences.sorting);
  const columns = useProgramTable({ actions, canWrite, status: assignments });

  return <Table
    label="Programs"
    columns={columns}
    query={query}
    selectedKey={selection.selectedProgramId}
    onRowSelect={selection.selectProgram}
    state={preferences}
  />;
}
