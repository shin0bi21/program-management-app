import { useMemo } from 'react';

import StatusLabel from '../../../../../../common/components/StatusLabel/StatusLabel';
import ActionsMenu from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table';
import { ACTIONS_COLUMN } from '../../../../../../common/components/Table/table.utils';
import type { Program } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import type { useProgramCycleAssignments } from '../../../hooks/data/useProgramCycleAssignments';

interface UseProgramTableOptions {
  actions: {
    editProgram: (program: Program) => void;
    manageProgramCycles: (program: Program) => void;
  };
  canWrite: boolean;
  status: Pick<ReturnType<typeof useProgramCycleAssignments>, 'assignments' | 'loading' | 'error'>;
}

/**
 * Builds program columns from current assignment status and the row actions the user can take.
 * @param options - Program actions, whether the user can use them, and assignment status state.
 * @example const columns = useProgramTable({ actions, canWrite, status })
 */
export default function useProgramTable({
  actions: { editProgram, manageProgramCycles },
  canWrite,
  status: { assignments, loading, error },
}: UseProgramTableOptions) {
  const statusColumn = useMemo<TableColumnDef<ProgramTableRow>>(() => {
    const activeProgramIds = new Set(
      assignments.filter(programCycle => programCycle.status === 'active').map(programCycle => programCycle.programId),
    );
    const getStatus = (program: ProgramTableRow) => {
      if (program.type === 'internal') return '—';
      if (error) return 'Unavailable';
      if (loading) return 'Loading…';

      return activeProgramIds.has(program.id) ? 'Active' : 'Inactive';
    };

    return {
      id: 'status',
      header: 'Status',
      size: 120,
      accessorFn: getStatus,
      // Assignment updates do not change program rows, so bypass the row's cached accessor value.
      cell: ({ row }) => {
        const label = getStatus(row.original);
        if (label !== 'Active' && label !== 'Inactive') return label;

        return <StatusLabel status={label === 'Active' ? 'active' : 'inactive'} label={label} />;
      },
    };
  }, [assignments, loading, error]);

  const programColumns = useMemo<TableColumnDef<ProgramTableRow>[]>(() => [
    { id: 'title', header: 'Program', accessorFn: program => program.title },
    { id: 'type', header: 'Type', accessorFn: program => program.type === 'internal' ? 'Internal' : 'Youth' },
    {
      id: 'ages',
      header: 'Ages',
      size: 120,
      accessorFn: program => {
        if (program.type === 'internal') return '—';
        return program.minAge === null ? 'All ages' : `${program.minAge}–${program.maxAge}`;
      },
    },
    {
      id: 'enrollmentRequired',
      header: 'Enrollment Required',
      accessorFn: program => {
        if (program.type === 'internal') return '—';
        return program.enrollmentRequired ? 'Yes' : 'No';
      },
    },
    ...(canWrite ? [{
      ...ACTIONS_COLUMN,
      cell: ({ row: { original: program } }) => program.type === 'youth' ? <ActionsMenu
        ariaLabel={`Actions for ${program.title}`}
        items={[
          { id: 'edit', label: 'Edit Program', onClick: () => editProgram(program) },
          { id: 'cycles', label: 'Assigned Cycles', onClick: () => manageProgramCycles(program) },
        ]}
      /> : null,
    } satisfies TableColumnDef<ProgramTableRow>] : []),
  ], [canWrite, editProgram, manageProgramCycles]);

  return useMemo(() => {
    const fields = programColumns.filter(column => column.id !== 'actions');
    const actions = programColumns.filter(column => column.id === 'actions');
    return [...fields, statusColumn, ...actions];
  }, [programColumns, statusColumn]);
}
