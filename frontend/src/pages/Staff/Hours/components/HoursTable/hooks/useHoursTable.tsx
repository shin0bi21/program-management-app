import { useMemo } from 'react';

import HoursCategoryLabel from '../../HoursCategoryLabel/HoursCategoryLabel';
import ActionsMenu from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table';
import { ACTIONS_COLUMN } from '../../../../../../common/components/Table/table.utils';
import type { Hours } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { formatShortDate } from '../../../../../../common/utils/date';
import type useHoursActions from '../../../hooks/actions/useHoursActions';

export interface UseHoursTableOptions {
  canWrite: boolean;
  actions: Pick<ReturnType<typeof useHoursActions>, 'edit' | 'delete'>;
}

/**
 * Builds hours columns with notes capped at 160px and actions for writable entries.
 * @param options - Page write permission and edit/delete callbacks.
 * @example A long note scrolls within its cell while read-only entries omit actions.
 */
export default function useHoursTable({
  canWrite,
  actions,
}: UseHoursTableOptions) {
  const { edit, delete: deleteHours } = actions;

  return useMemo(() => {
    /**
     * Displays edit/delete actions for a writable entry.
     * @param entry - Hours entry.
     * @example renderActionsMenu({ ...entry, writable: false }) // null
     */
    function renderActionsMenu(entry: Hours) {
      if (!entry.writable) return null;
      return <ActionsMenu
        ariaLabel={`Actions for ${entry.categoryLabel} on ${entry.date}`}
        items={[
          { id: 'edit', label: 'Edit', onClick: () => edit(entry) },
          { id: 'delete', label: 'Delete', variant: 'danger', onClick: () => deleteHours(entry) },
        ]}
      />;
    }

    const tableColumns: TableColumnDef<Hours>[] = [
      { id: 'firstName', header: 'First Name', accessorFn: entry => entry.firstName },
      { id: 'lastName', header: 'Last Name', accessorFn: entry => entry.lastName },
      { id: 'date', header: 'Date', size: 140, accessorFn: entry => formatShortDate(entry.date) },
      { id: 'cycle', header: 'Cycle', accessorFn: entry => entry.cycle },
      { id: 'program', header: 'Program', accessorFn: entry => entry.program },
      {
        id: 'category', header: 'Category', accessorFn: entry => entry.categoryLabel,
        cell: ({ row }) => <HoursCategoryLabel entry={row.original} />,
      },
      { id: 'hours', header: 'Hours', size: 100, accessorFn: entry => entry.hours },
      {
        id: 'note',
        header: 'Note',
        accessorFn: entry => entry.note,
        cell: ({ row }) => (
          <div style={{ maxHeight: 160, overflowY: 'auto' }}>{row.original.note}</div>
        ),
      },
    ];

    if (canWrite) {
      tableColumns.push({
        ...ACTIONS_COLUMN,
        cell: ({ row }) => renderActionsMenu(row.original),
      });
    }

    return tableColumns;
  }, [canWrite, deleteHours, edit]);
}
