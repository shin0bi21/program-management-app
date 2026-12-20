import { useMemo } from 'react';

import HoursCategoryLabel from '../../HoursCategoryLabel/HoursCategoryLabel';
import ActionsMenu from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table.types';
import type { StaffReference } from '../../../../../../../../backend/src/features/referenceData/common/contracts/referenceData.schemas';
import type { Hours } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { formatShortDate } from '../../../../../../common/utils/date';
import type useHoursActions from '../../../hooks/actions/useHoursActions';

interface UseHoursTableOptions {
  canWrite: boolean;
  staff: readonly StaffReference[] | undefined;
  actions: Pick<ReturnType<typeof useHoursActions>, 'edit' | 'delete'>;
}

/**
 * Builds hours columns with notes capped at 160px and actions for writable entries.
 * @param options - Staff permissions and edit/delete callbacks.
 * @example A long note scrolls within its cell while read-only staff entries omit actions.
 */
export default function useHoursTable({
  canWrite,
  staff,
  actions,
}: UseHoursTableOptions) {
  const { edit, delete: deleteHours } = actions;
  const staffById = useMemo(() => new Map((staff ?? []).map(member => [member.id, member])), [staff]);

  return useMemo(() => {
    /**
     * Displays edit/delete actions when the entry's staff member is writable.
     * @param row - Hours entry and its owning staff member.
     * @example An entry belonging to a read-only staffMember returns null.
     */
    function renderActionsMenu(row: Hours) {
      if (!staffById.get(row.staffId)?.writable) return null;
      return <ActionsMenu
        ariaLabel={`Actions for ${row.categoryLabel} on ${row.date}`}
        items={[
          { id: 'edit', label: 'Edit', onClick: () => edit(row) },
          { id: 'delete', label: 'Delete', variant: 'danger', onClick: () => deleteHours(row) },
        ]}
      />;
    }

    const tableColumns: TableColumnDef<Hours>[] = [
      { id: 'firstName', header: 'First Name', accessorFn: row => row.firstName },
      { id: 'lastName', header: 'Last Name', accessorFn: row => row.lastName },
      { id: 'date', header: 'Date', size: 140, accessorFn: row => formatShortDate(row.date) },
      { id: 'cycle', header: 'Cycle', accessorFn: row => row.cycle },
      { id: 'program', header: 'Program', accessorFn: row => row.program },
      {
        id: 'category', header: 'Category', accessorFn: row => row.categoryLabel,
        cell: ({ row }) => <HoursCategoryLabel item={row.original} />,
      },
      { id: 'hours', header: 'Hours', size: 100, accessorFn: row => row.hours },
      {
        id: 'note',
        header: 'Note',
        accessorFn: row => row.note,
        cell: ({ row }) => (
          <div style={{ maxHeight: 160, overflowY: 'auto' }}>{row.original.note}</div>
        ),
      },
    ];

    if (canWrite) {
      tableColumns.push({
        id: 'actions',
        header: '',
        size: 40,
        enableResizing: false,
        enableHiding: false,
        cell: ({ row }) => renderActionsMenu(row.original),
      });
    }

    return tableColumns;
  }, [canWrite, deleteHours, edit, staffById]);
}
