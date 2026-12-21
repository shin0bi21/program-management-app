import { useMemo } from 'react';

import HoursCategoryLabel from '../../HoursCategoryLabel/HoursCategoryLabel';
import ActionsMenu from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import {
  TableTextAreaEditor,
  TableTextOverlay,
  TableTextPreview,
} from '../../../../../../common/components/Table/components/TableTextCell/TableTextCell';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table.types';
import type { StaffReference } from '../../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';
import type { Hours } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { formatShortDate } from '../../../../../../common/utils/date';
import type useHoursActions from '../../../hooks/actions/useHoursActions';

interface UseHoursTableOptions {
  canWrite: boolean;
  staff: readonly StaffReference[] | undefined;
  actions: Pick<ReturnType<typeof useHoursActions>, 'edit' | 'delete' | 'patch'>;
}

/**
 * Builds hours columns with single-line notes, preview/edit overlays, and actions for writable entries.
 * @param options - Staff permissions and edit/delete/patch callbacks.
 * @example Clicking a note opens its full text; double-clicking edits writable entries inline.
 */
export default function useHoursTable({
  canWrite,
  staff,
  actions,
}: UseHoursTableOptions) {
  const { edit, delete: deleteHours, patch } = actions;
  const staffById = useMemo(() => new Map((staff ?? []).map(member => [member.id, member])), [staff]);

  return useMemo(() => {
    /**
     * Checks whether the signed-in user may edit the entry's owning staff member.
     * @param row - Hours entry whose owning staff writability is checked.
     * @example Returns false for read-only users or entries belonging to read-only staff.
     */
    function canEditRow(row: Hours) {
      return canWrite && Boolean(staffById.get(row.staffId)?.writable);
    }

    /**
     * Displays edit/delete actions when the entry's staff member is writable.
     * @param row - Hours entry and its owning staff member.
     * @example An entry belonging to a read-only staffMember returns null.
     */
    function renderActionsMenu(row: Hours) {
      if (!canEditRow(row)) return null;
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
        cell: ({ row }) => <TableTextPreview value={row.original.note} />,
        cellInteraction: {
          overlayLabel: 'Note',
          canEdit: canEditRow,
          renderPreview: ({ row }) => <TableTextOverlay value={row.note} />,
          renderEditor: ({ row, close }) => (
            <TableTextAreaEditor
              ariaLabel="Edit note"
              value={row.note}
              onSave={async note => {
                await patch(row, { note });
              }}
              onClose={close}
            />
          ),
        },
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
  }, [canWrite, deleteHours, edit, patch, staffById]);
}
