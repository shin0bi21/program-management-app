import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import Button from '../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import Table from '../../../../../common/components/Table/Table';
import TaskModal from '../TaskModal/TaskModal';
import useTaskTable from './hooks/useTaskTable';
import useTaskTableData from './hooks/useTaskTableData';
import { deleteTask, setTaskStatus } from '../../api/tasks.api';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useTaskSelection from '../../hooks/selection/useTaskSelection';
import type { Task, TaskFilters } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import type { TaskSortKey } from '../../../../../../../backend/src/features/staff/tasks/table/contracts/taskTable.schemas';

interface TaskTableProps {
  queryKey: readonly unknown[];
  canWrite: boolean;
  filters: TaskFilters;
  today: string;
  preferences: ReturnType<typeof useTablePreferences<TaskSortKey>>;
  selection: Pick<ReturnType<typeof useTaskSelection>, 'selectedTaskId' | 'selectTask' | 'onTaskSynced' | 'removeSelectedTask'>;
  ready?: boolean;
}

/**
 * Displays filtered task rows and saves the changes made from them.
 * @param props.queryKey - Page namespace for task queries; the table's rows load under its 'table' key.
 * @param props.selection - Shared task selection, told about each saved or deleted task.
 * @example <TaskTable {...tableProps} />
 */
export default function TaskTable({
  queryKey, canWrite, filters, today, preferences, selection, ready = true,
}: TaskTableProps) {
  const { onTaskSynced, removeSelectedTask } = selection;
  const { statuses } = filters;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();
  const [actionError, setActionError] = useState<string | null>(null);

  // Rows.
  const query = useTaskTableData(queryKey, filters, preferences.sorting, today, ready);
  const hasFilters = Boolean(filters.search)
    || filters.cycleIds.length > 0
    || filters.staffIds.length > 0
    || filters.programIds.length > 0
    || filters.categories.length > 0
    || statuses.length > 0;

  // Cache synchronization.
  const refreshTaskOverview = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [...queryKey, 'overview'] });
  }, [queryClient, queryKey]);

  const syncTask = useCallback((task: Task, operation: 'create' | 'update' = 'update') => {
    // Only the server knows where a new row belongs.
    if (operation === 'create') {
      void queryClient.invalidateQueries({ queryKey: [...queryKey, 'table'] });
    } else {
      replaceInfiniteListRow(queryClient, [...queryKey, 'table'], task);
    }

    onTaskSynced(task);
    refreshTaskOverview();
  }, [onTaskSynced, queryClient, queryKey, refreshTaskOverview]);

  // Add and edit workflows.
  const openAddTaskModal = useCallback(() => {
    openModal(TaskModal, { onSaved: task => syncTask(task, 'create') });
  }, [openModal, syncTask]);

  const openEditTaskModal = useCallback((task: Task) => {
    openModal(TaskModal, { task, onSaved: syncTask });
  }, [openModal, syncTask]);

  // Status workflow.
  const setStatus = useCallback(async (task: Task, status: Task['status']) => {
    setActionError(null);

    try {
      syncTask(await setTaskStatus(task.id, status));
      // The task may no longer match a status filter.
      if (statuses.length) void queryClient.invalidateQueries({ queryKey: [...queryKey, 'table'] });
    } catch {
      setActionError('Unable to update task status.');
    }
  }, [queryClient, queryKey, statuses, syncTask]);

  // Delete workflow (confirmation and removal).
  const requestDelete = useCallback((task: Task) => openModal(ConfirmModal, {
    title: 'Delete Task',
    message: `Delete “${task.title}”?`,
    action: 'delete',
    onConfirm: async () => {
      await deleteTask(task.id);

      removeInfiniteListRow(queryClient, [...queryKey, 'table'], task.id);
      removeSelectedTask(task.id);
      refreshTaskOverview();
    },
  }), [openModal, queryClient, queryKey, refreshTaskOverview, removeSelectedTask]);

  const columns = useTaskTable({
    canWrite,
    actions: { setStatus, edit: openEditTaskModal, delete: requestDelete },
  });

  return <>
    <MessageOverlay messages={[actionError]} />
    <Table
      label="Tasks"
      columns={columns}
      actions={canWrite && <Button onClick={openAddTaskModal}>+ Add</Button>}
      query={query}
      filtered={hasFilters}
      getRowTone={getTaskTone}
      selectedKey={selection.selectedTaskId}
      onRowSelect={selection.selectTask}
      state={preferences}
    />
  </>;
}

/** Marks overdue tasks red, as the calendar does. */
function getTaskTone(task: Task) {
  return task.schedule === 'overdue' ? 'danger' : undefined;
}
