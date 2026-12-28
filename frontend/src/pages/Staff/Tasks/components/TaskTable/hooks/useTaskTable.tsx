import { useMemo, type ComponentProps } from 'react';

import Label from '../../../../../../common/components/Label/Label';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table';
import { ACTIONS_COLUMN } from '../../../../../../common/components/Table/table.utils';
import { formatShortDate } from '../../../../../../common/utils/date';

import TaskStatusLabel from '../../TaskStatusLabel/TaskStatusLabel';
import TaskActionsMenu from '../TaskActionsMenu';
import type { Task } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

export interface UseTaskTableOptions {
  canWrite: boolean;
  actions: ComponentProps<typeof TaskActionsMenu>['actions'];
}

/**
 * Supplies task columns and permitted row actions for the table.
 * @param options - Write capability and page-coordinated task commands.
 * @example useTaskTable({ canWrite, actions })
 */
export default function useTaskTable({
  canWrite,
  actions,
}: UseTaskTableOptions) {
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
      header: 'Task',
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
      cell: ({ row }) => {
        const task = row.original;
        const date = formatShortDate(task.dueDate);
        return task.schedule === 'overdue' ? <>{date} <Label tone="danger">{task.scheduleLabel}</Label></> : date;
      },
    },
    {
      id: 'status',
      header: 'Status',
      size: 150,
      accessorFn: task => task.status,
      cell: ({ row }) => <TaskStatusLabel task={row.original} />,
    },
    ...(canWrite ? [{
      ...ACTIONS_COLUMN,
      cell: ({ row }) => <TaskActionsMenu task={row.original} actions={menuActions} />,
    } satisfies TableColumnDef<Task>] : []),
  ], [canWrite, menuActions]);
}
