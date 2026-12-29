import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import TaskModal from '../../components/TaskModal/TaskModal';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import type { DateRange } from '../../../../../common/utils/dateRange';
import { deleteTask, setTask, setTaskStatus } from '../../api/tasks.api';
import type { Task, SetTaskInput } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

interface UseTaskActionsOptions {
  taskQueryKey: readonly unknown[];
  taskTableQueryKey: readonly unknown[];
  onTaskSynced: (task: Task) => void;
  onTaskRemoved: (taskId: Task['id']) => void;
}

/**
 * Coordinates task modal/confirmation workflows, mutations, and cache reconciliation.
 * @param options - Query prefixes, selected task context, and callbacks that notify the page of saved and deleted tasks.
 * @example actions.setStatus(task, 'closed')
 */
export default function useTaskActions({
  taskQueryKey,
  taskTableQueryKey,
  onTaskRemoved,
  onTaskSynced,
}: UseTaskActionsOptions) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal();
  const calendarCacheRef = useRef<{ upsert: (task: Task) => void; remove: (task: Task) => void } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Cache synchronization.
  const refreshTaskOverview = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [...taskQueryKey, 'overview'] });
  }, [queryClient, taskQueryKey]);

  const syncTask = useCallback((task: Task, operation: 'create' | 'update' = 'update') => {
    if (operation === 'create') {
      void queryClient.invalidateQueries({ queryKey: taskTableQueryKey });
    } else {
      replaceInfiniteListRow(queryClient, taskTableQueryKey, task);
    }

    calendarCacheRef.current?.upsert(task);
    onTaskSynced(task);
    refreshTaskOverview();
  }, [onTaskSynced, queryClient, refreshTaskOverview, taskTableQueryKey]);

  const saveTask = useCallback(async (input: SetTaskInput, task?: Task) => {
    const saved = await setTask(input, task?.id);
    syncTask(saved, task ? 'update' : 'create');
  }, [syncTask]);

  const openAddTaskModal = useCallback((context: Partial<Pick<Task, 'startDate' | 'dueDate' | 'staffId'>>) => {
    openModal(TaskModal, { context, onSave: saveTask });
  }, [openModal, saveTask]);

  const openEditTaskModal = useCallback((task: Task) => {
    openModal(TaskModal, { task, onSave: saveTask });
  }, [openModal, saveTask]);

  // Placement and status workflows.
  const setTaskRange = useCallback(async (
    task: Task,
    nextRange: DateRange,
    action: 'move' | 'resize',
    staffId: Task['staffId'] = task.staffId,
  ) => {
    setActionError(null);

    try {
      const updatedTask = await setTask({
        title: task.title,
        details: task.details,
        programId: task.programId,
        category: task.category,
        staffId,
        startDate: nextRange.start,
        dueDate: nextRange.end,
      }, task.id);

      syncTask(updatedTask);

      return updatedTask;
    } catch {
      setActionError(`Unable to ${action} task.`);
      return null;
    }
  }, [syncTask]);

  const setStatus = useCallback(async (task: Task, status: Task['status']) => {
    setActionError(null);

    try {
      const updatedTask = await setTaskStatus(task.id, status);

      syncTask(updatedTask);
      for (const taskStatus of [task.status, updatedTask.status]) {
        void queryClient.invalidateQueries({ queryKey: [...taskTableQueryKey, { statuses: [taskStatus] }] });
      }
    } catch {
      setActionError('Unable to update task status.');
    }
  }, [queryClient, syncTask, taskTableQueryKey]);

  // Delete workflow (confirmation and removal).
  const deleteTaskAction = useCallback(async (task: Task) => {
    await deleteTask(task.id);

    removeInfiniteListRow(queryClient, taskTableQueryKey, task.id);
    calendarCacheRef.current?.remove(task);
    onTaskRemoved(task.id);
    refreshTaskOverview();
  }, [onTaskRemoved, queryClient, refreshTaskOverview, taskTableQueryKey]);

  const requestDelete = useCallback((task: Task) => openModal(ConfirmModal, {
    title: 'Delete Task',
    message: `Delete “${task.title}”?`,
    action: 'delete',
    onConfirm: () => deleteTaskAction(task),
  }), [openModal, deleteTaskAction]);

  return {
    add: openAddTaskModal,
    edit: openEditTaskModal,
    delete: requestDelete,
    setStatus,
    setTaskRange,
    actionError,
    calendarCacheRef,
  };
}
