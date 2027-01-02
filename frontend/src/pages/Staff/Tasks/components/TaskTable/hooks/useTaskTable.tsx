import { useMemo, type ComponentProps } from 'react';

import type { TableColumnDef } from '../../../../../../common/components/Table/Table';
import { ACTIONS_COLUMN } from '../../../../../../common/components/Table/table.utils';
import ProgramCategoryLabel from '../../../../../../common/features/ProgramCategoryLabel/ProgramCategoryLabel';
import { formatShortDate } from '../../../../../../common/utils/date';

import TaskStatusLabel from '../../TaskStatusLabel/TaskStatusLabel';
import TaskActionsMenu from '../TaskActionsMenu';
import type { Task } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

interface UseTaskTableOptions {
  actions: ComponentProps<typeof TaskActionsMenu>['actions'];
}

/**
 * Supplies task columns and row actions for the table.
 * @param options - The table's task actions.
 * @example useTaskTable({ actions })
 */
export default function useTaskTable({ actions }: UseTaskTableOptions) {
  const { setStatus, edit, delete: deleteTask } = actions;
  const menuActions = useMemo(
    () => ({ setStatus, edit, delete: deleteTask }),
    [deleteTask, edit, setStatus],
  );

  return useMemo<TableColumnDef<Task>[]>(() => [
    {
      id: 'firstName',
      header: 'First Name',
      size: 150,
      accessorFn: task => task.firstName,
    },
    {
      id: 'lastName',
      header: 'Last Name',
      size: 150,
      accessorFn: task => task.lastName,
    },
    {
      id: 'title',
      header: 'Title',
      accessorFn: task => task.title,
    },
    {
      id: 'program',
      header: 'Program',
      size: 160,
      accessorFn: task => task.program,
    },
    {
      id: 'category',
      header: 'Category',
      size: 150,
      accessorFn: task => task.categoryLabel,
      cell: ({ row }) => <ProgramCategoryLabel category={row.original.category} label={row.original.categoryLabel} />,
    },
    {
      id: 'startDate',
      header: 'Start',
      size: 140,
      accessorFn: task => formatShortDate(task.startDate),
    },
    {
      id: 'dueDate',
      header: 'Due',
      size: 140,
      accessorFn: task => formatShortDate(task.dueDate),
    },
    {
      id: 'status',
      header: 'Status',
      size: 150,
      accessorFn: task => task.status,
      cell: ({ row }) => <TaskStatusLabel task={row.original} />,
    },
    {
      ...ACTIONS_COLUMN,
      cell: ({ row }) => <TaskActionsMenu task={row.original} actions={menuActions} />,
    },
  ], [menuActions]);
}
