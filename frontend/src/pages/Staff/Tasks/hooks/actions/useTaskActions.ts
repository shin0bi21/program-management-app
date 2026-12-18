import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import type { DateRange } from '../../../../../common/utils/dateRange';
import { deleteTask, setTask, setTaskPlacement, setTaskStatus } from '../../api/tasks.api';
import type { Task, SetTaskInput } from '../../../../../../../backend/src/features/staff/tasks/contracts/task.schemas';
import type { AddTaskFormContext, TaskCalendarCache, TaskModalTarget } from '../../types';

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
  const calendarCacheRef = useRef<TaskCalendarCache | null>(null);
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

  // Task modal workflow (add, edit, save).
  const [taskModalTarget, setTaskModalTarget] = useState<TaskModalTarget | null>(null);
  const editedTaskId = taskModalTarget?.mode === 'edit' ? taskModalTarget.task.id : undefined;

  const openAddTaskModal = useCallback((context: AddTaskFormContext) => {
    setTaskModalTarget({ mode: 'add', context });
  }, []);

  const openEditTaskModal = useCallback((task: Task) => {
    setTaskModalTarget({ mode: 'edit', task });
  }, []);

  const closeTaskModal = useCallback(() => setTaskModalTarget(null), []);

  const saveTask = useCallback(async (input: SetTaskInput) => {
    const saved = await setTask(input, editedTaskId);
    syncTask(saved, editedTaskId ? 'update' : 'create');

  }, [editedTaskId, syncTask]);

  // Placement and status workflows.
  const setTaskRange = useCallback(async (
    task: Task,
    nextRange: DateRange,
    action: 'move' | 'resize',
    staffId: Task['staffId'] = task.staffId,
  ) => {
    setActionError(null);

    try {
      const updatedTask = await setTaskPlacement(task.id, {
        startDate: nextRange.start,
        dueDate: nextRange.end,
        ...(staffId !== task.staffId ? { staffId } : {}),
      });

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
  const [confirmation, setConfirmation] = useState<ConfirmAction | null>(null);

  const deleteTaskAction = useCallback(async (task: Task) => {
    await deleteTask(task.id);

    removeInfiniteListRow(queryClient, taskTableQueryKey, task.id);
    setTaskModalTarget(current => (
      current?.mode === 'edit' && current.task.id === task.id ? null : current
    ));
    calendarCacheRef.current?.remove(task.id);
    onTaskRemoved(task.id);
    refreshTaskOverview();
  }, [onTaskRemoved, queryClient, refreshTaskOverview, taskTableQueryKey]);

  const requestDelete = useCallback((task: Task) => setConfirmation({
    title: 'Delete Task',
    message: `Delete “${task.title}”?`,
    action: 'delete',
    onConfirm: () => deleteTaskAction(task),
  }), [deleteTaskAction]);

  const closeConfirmation = useCallback(() => setConfirmation(null), []);

  return {
    add: openAddTaskModal,
    edit: openEditTaskModal,
    delete: requestDelete,
    setStatus,
    setTaskRange,
    taskModal: {
      target: taskModalTarget,
      save: saveTask,
      close: closeTaskModal,
    },
    confirmation: {
      action: confirmation,
      close: closeConfirmation,
    },
    actionError,
    calendarCacheRef,
  };
}
