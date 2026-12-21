import { useMemo } from 'react';

import HoursCategoryLabel from '../../HoursCategoryLabel/HoursCategoryLabel';
import ActionsMenu from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import FloatingSelect from '../../../../../../common/components/FloatingSelect/FloatingSelect';
import {
  TableInputEditor,
  TableInputOverlay,
  TableInputPreview,
} from '../../../../../../common/components/Table/components/TableInputCell/TableInputCell';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table.types';
import type { StaffReference } from '../../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';
import type { Hours, HoursReferenceData } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { formatShortDate } from '../../../../../../common/utils/date';
import type useHoursActions from '../../../hooks/actions/useHoursActions';

interface UseHoursTableOptions {
  canWrite: boolean;
  staff: readonly StaffReference[] | undefined;
  categories?: HoursReferenceData['categories'];
  actions: Pick<ReturnType<typeof useHoursActions>, 'edit' | 'delete' | 'patch'>;
}

/**
 * Builds hours columns with single-line notes, preview/edit overlays, and actions for writable entries.
 * @param options - Staff permissions, category options, and edit/delete/patch callbacks.
 * @example Clicking a note opens its full text; double-clicking edits writable entries inline.
 */
export default function useHoursTable({
  canWrite,
  staff,
  categories,
  actions,
}: UseHoursTableOptions) {
  const { edit, delete: deleteHours, patch } = actions;
  const staffById = useMemo(() => new Map((staff ?? []).map(member => [member.id, member])), [staff]);
  const categoryOptions = useMemo(
    () => (categories ?? []).map(({ id, name }) => ({ id, label: name })),
    [categories],
  );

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
      {
        id: 'date',
        header: 'Date',
        size: 140,
        accessorFn: row => formatShortDate(row.date),
        cellInteraction: {
          overlayLabel: 'Date',
          canEdit: canEditRow,
          renderEditor: context => (
            <TableInputEditor
              type="date"
              context={context}
              ariaLabel="Edit date"
              value={context.row.date}
              validate={nextValue => !nextValue ? 'Select a valid date.' : null}
              onSave={date => patch(context.row, { date })}
            />
          ),
        },
      },
      { id: 'cycle', header: 'Cycle', accessorFn: row => row.cycle },
      { id: 'program', header: 'Program', accessorFn: row => row.program },
      {
        id: 'category',
        header: 'Category',
        accessorFn: row => row.categoryLabel,
        cell: ({ row }) => <HoursCategoryLabel item={row.original} />,
        cellInteraction: {
          overlayLabel: 'Category',
          canEdit: row => canEditRow(row) && categoryOptions.length > 0,
          renderEditor: context => (
            <FloatingSelect
              id={`hours-category-${context.row.id}`}
              value={context.row.category}
              options={categoryOptions}
              ariaLabel="Edit category"
              disabled={context.disabled}
              defaultOpen
              onDismiss={context.cancel}
              onChange={category => {
                void context.commit(async () => {
                  await patch(context.row, { category: category as Hours['category'] });
                }, { restoreFocus: false });
              }}
            />
          ),
        },
      },
      {
        id: 'hours',
        header: 'Hours',
        size: 100,
        accessorFn: row => row.hours,
        cellInteraction: {
          overlayLabel: 'Hours',
          canEdit: canEditRow,
          renderEditor: context => (
            <TableInputEditor
              type="number"
              step="any"
              context={context}
              ariaLabel="Edit hours"
              value={String(context.row.hours)}
              validate={nextValue => {
                const parsed = Number(nextValue);
                return !nextValue.trim() || !Number.isFinite(parsed) ? 'Enter a valid number.' : null;
              }}
              onSave={nextValue => patch(context.row, { hours: Number(nextValue) })}
            />
          ),
        },
      },
      {
        id: 'note',
        header: 'Note',
        accessorFn: row => row.note,
        cell: ({ row }) => <TableInputPreview value={row.original.note} />,
        cellInteraction: {
          overlayLabel: 'Note',
          canEdit: canEditRow,
          renderPreview: ({ row }) => <TableInputOverlay value={row.note} />,
          renderEditor: context => (
            <TableInputEditor
              type="text"
              context={context}
              ariaLabel="Edit note"
              value={context.row.note}
              onSave={note => patch(context.row, { note })}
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
  }, [canWrite, categoryOptions, deleteHours, edit, patch, staffById]);
}
