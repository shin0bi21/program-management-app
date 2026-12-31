import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import Button from '../../../../../common/components/Button/Button';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import Table from '../../../../../common/components/Table/Table';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { ProgramSortKey } from '../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import ProgramCyclesModal from '../ProgramCyclesModal/ProgramCyclesModal';
import ProgramModal from '../ProgramModal/ProgramModal';
import useProgramTableData from './hooks/useProgramTableData';
import useProgramTable from './hooks/useProgramTable';
import useRefreshProgramCycles from '../../hooks/data/useRefreshProgramCycles';
import { replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type { useProgramCycleAssignments } from '../../hooks/data/useProgramCycleAssignments';
import type useProgramSelection from '../../hooks/selection/useProgramSelection';

interface ProgramTableProps {
  queryKey: readonly unknown[];
  assignments: ReturnType<typeof useProgramCycleAssignments>;
  canWrite: boolean;
  preferences: ReturnType<typeof useTablePreferences<ProgramSortKey>>;
  selection: Pick<ReturnType<typeof useProgramSelection>, 'selectedProgramId' | 'selectProgram' | 'updateSelectedProgram'>;
}

/**
 * Displays program rows with page-supplied assignment statuses and saves the changes made from them.
 * @param props.queryKey - Page namespace for program queries; the table's rows load under its 'table' key.
 * @example <ProgramTable {...tableProps} />
 */
export default function ProgramTable({
  queryKey,
  assignments,
  canWrite,
  preferences,
  selection,
}: ProgramTableProps) {
  const { updateSelectedProgram } = selection;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();
  const refreshProgramCycles = useRefreshProgramCycles();

  // Rows.
  const query = useProgramTableData(queryKey, preferences.sorting);

  // Cache synchronization.
  const syncProgram = useCallback((program: Program) => {
    replaceInfiniteListRow(queryClient, [...queryKey, 'table'], program);
    updateSelectedProgram(program);
    void refreshProgramCycles();
  }, [queryClient, queryKey, refreshProgramCycles, updateSelectedProgram]);

  // Add and edit workflows.
  const addProgram = useCallback(() => {
    openModal(ProgramModal, {
      onSaved: () => { void queryClient.invalidateQueries({ queryKey: [...queryKey, 'table'] }); },
    });
  }, [openModal, queryClient, queryKey]);

  const editProgram = useCallback((program: Program) => {
    openModal(ProgramModal, { program, onSaved: syncProgram });
  }, [openModal, syncProgram]);

  // Assigned cycles.
  const manageProgramCycles = useCallback((program: Program) => {
    openModal(ProgramCyclesModal, { program, onSaved: refreshProgramCycles });
  }, [openModal, refreshProgramCycles]);

  const columns = useProgramTable({ actions: { editProgram, manageProgramCycles }, canWrite, status: assignments });

  return <Table
    label="Programs"
    columns={columns}
    actions={canWrite && <Button onClick={addProgram}>+ Add Program</Button>}
    query={query}
    selectedKey={selection.selectedProgramId}
    onRowSelect={selection.selectProgram}
    state={preferences}
  />;
}
