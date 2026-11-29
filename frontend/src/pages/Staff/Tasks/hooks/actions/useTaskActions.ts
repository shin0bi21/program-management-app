import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import { setHours } from '../../../Hours/api/hours.api';
import type { Hours } from '../../../Hours/types';
import {
  deleteTask,
  setTask,
  updateTaskPlacement,
  updateTaskState,
  type SetTaskInput,
} from '../../api/tasks.api';
import type { AddTaskFormContext, Task, TaskActions, TaskCalendarCache, TaskModalState } from '../../types';

interface UseTaskActionsOptions {
  taskQueryKey: readonly unknown[];
  taskTableQueryKey: readonly unknown[];
  hoursQueryKey: readonly unknown[];
  selectedTask?: Task | null;
  onTaskSynced?: (task: Task) => void;
  onTaskRemoved?: (taskId: Task['id']) => void;
}

/**
 * Coordinates task modal/confirmation workflows, mutations, and cache reconciliation.
 * @param options - Query prefixes, selected task context, and callbacks that notify the page of saved and deleted tasks.
 * @example actions.hoursModal.save(input) // saves Hours and refreshes affected task and Hours views
 */
export default function useTaskActions({
  taskQueryKey,
  taskTableQueryKey,
  hoursQueryKey,
  selectedTask = null,
  onTaskRemoved,
  onTaskSynced,
}: UseTaskActionsOptions): TaskActions {
  const queryClient = useQueryClient();
  const calendarCacheRef = useRef<TaskCalendarCache | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Pending task locks.
  const pendingTaskIdsRef = useRef(new Set<Task['id']>());
  const [pendingTaskIds, setPendingTaskIds] = useState<ReadonlySet<Task['id']>>(() => new Set());

  /**
   * Marks a task pending before its request starts and rejects overlapping actions for that task.
   * @example startTaskAction(task.id) // false while another action is pending
   */
  const startTaskAction = useCallback((taskId: Task['id']) => {
    if (pendingTaskIdsRef.current.has(taskId)) return false;

    pendingTaskIdsRef.current.add(taskId);
    setPendingTaskIds(new Set(pendingTaskIdsRef.current));

    return true;
  }, []);

  /** Clears the pending flag after an action settles. @example finishTaskAction(task.id) */
  const finishTaskAction = useCallback((taskId: Task['id']) => {
    pendingTaskIdsRef.current.delete(taskId);
    setPendingTaskIds(new Set(pendingTaskIdsRef.current));
  }, []);

  const isTaskPending = useCallback(
    (taskId: Task['id']) => pendingTaskIds.has(taskId),
    [pendingTaskIds],
  );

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
    onTaskSynced?.(task);
    refreshTaskOverview();
  }, [onTaskSynced, queryClient, refreshTaskOverview, taskTableQueryKey]);

  // Task modal workflow (add, edit, save).
  const [taskModalState, setTaskModalState] = useState<TaskModalState>(null);
  const editedTaskId = taskModalState?.mode === 'edit' ? taskModalState.task.id : undefined;

  const openAddTaskModal = useCallback((context: AddTaskFormContext) => {
    setTaskModalState({ mode: 'add', context });
  }, []);

  const openEditTaskModal = useCallback((task: Task) => {
    if (pendingTaskIdsRef.current.has(task.id)) return;
    setTaskModalState({ mode: 'edit', task });
  }, []);

  const closeTaskModal = useCallback(() => setTaskModalState(null), []);

  const saveTask = useCallback(async (input: SetTaskInput) => {
    if (editedTaskId && !startTaskAction(editedTaskId)) {
      throw new Error('Task is being updated. Try again.');
    }

    try {
      const saved = await setTask(input, editedTaskId);
      syncTask(saved, editedTaskId ? 'update' : 'create');
    } finally {
      if (editedTaskId) finishTaskAction(editedTaskId);
    }
  }, [editedTaskId, finishTaskAction, startTaskAction, syncTask]);

  // Hours logging workflow.
  const [hoursModalOpen, setHoursModalOpen] = useState(false);

  useEffect(() => {
    if (!selectedTask?.id) setHoursModalOpen(false);
  }, [selectedTask?.id]);

  const openHoursModal = useCallback(() => setHoursModalOpen(true), []);
  const closeHoursModal = useCallback(() => setHoursModalOpen(false), []);

  const logHours = useCallback(async (input: Partial<Hours>, completeTask = false) => {
    const taskId = input.type === 'task' ? input.taskId : undefined;

    if (taskId && !startTaskAction(taskId)) throw new Error('Task is being updated. Try again.');

    try {
      const saved = await setHours(input, undefined, completeTask);
      const { updatedTasks } = saved;

      setActionError(null);

      if (input.type === 'task') {
        if (updatedTasks?.length) {
          updatedTasks.forEach(task => syncTask(task));
        } else {
          // A committed save must not invite duplicate submission if its task projection is unavailable.
          setActionError('Hours saved, but task details could not be refreshed. Reload the page to see the updated task.');
        }
      } else {
        refreshTaskOverview();
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [...hoursQueryKey, 'table'] }),
        queryClient.invalidateQueries({ queryKey: [...hoursQueryKey, 'dashboard'] }),
        queryClient.invalidateQueries({ queryKey: [...taskQueryKey, 'hours-options'] }),
      ]);
    } finally {
      if (taskId) finishTaskAction(taskId);
    }
  }, [finishTaskAction, hoursQueryKey, queryClient, refreshTaskOverview, startTaskAction, syncTask, taskQueryKey]);

  // Placement and status workflows.
  const setTaskRange = useCallback<TaskActions['setTaskRange']>(async (
    task,
    nextRange,
    action,
    staffId = task.staffId,
  ) => {
    setActionError(null);

    if (!startTaskAction(task.id)) return null;

    try {
      const updatedTask = await updateTaskPlacement(task.id, {
        startDate: nextRange.start,
        dueDate: nextRange.end,
        ...(staffId !== task.staffId ? { staffId } : {}),
      });

      syncTask(updatedTask);

      return updatedTask;
    } catch {
      setActionError(`Unable to ${action} task.`);
      return null;
    } finally {
      finishTaskAction(task.id);
    }
  }, [finishTaskAction, startTaskAction, syncTask]);

  const setState = useCallback<TaskActions['setState']>(async (task, state) => {
    setActionError(null);

    if (!startTaskAction(task.id)) return;

    try {
      const updatedTask = await updateTaskState(task.id, state);

      syncTask(updatedTask);
    } catch {
      setActionError('Unable to update task status.');
    } finally {
      finishTaskAction(task.id);
    }
  }, [finishTaskAction, startTaskAction, syncTask]);

  // Delete workflow (confirmation and removal).
  const [confirmation, setConfirmation] = useState<ConfirmAction | null>(null);

  const deleteTaskAction = useCallback(async (task: Task) => {
    if (!startTaskAction(task.id)) {
      throw new Error('Task is being updated. Try again.');
    }

    try {
      await deleteTask(task.id);

      removeInfiniteListRow(queryClient, taskTableQueryKey, task.id);
      setTaskModalState(current => (
        current?.mode === 'edit' && current.task.id === task.id ? null : current
      ));
      calendarCacheRef.current?.remove(task.id);
      onTaskRemoved?.(task.id);
      refreshTaskOverview();
    } finally {
      finishTaskAction(task.id);
    }
  }, [finishTaskAction, onTaskRemoved, queryClient, refreshTaskOverview, startTaskAction, taskTableQueryKey]);

  const requestDelete = useCallback((task: Task) => setConfirmation({
    title: 'Delete Task',
    message: `Delete “${task.title}”? Tasks with logged time cannot be deleted.`,
    confirmVariant: 'danger',
    successMessage: 'Task deleted',
    onConfirm: () => deleteTaskAction(task),
  }), [deleteTaskAction]);

  const closeConfirmation = useCallback(() => setConfirmation(null), []);

  return {
    isTaskPending,
    add: openAddTaskModal,
    edit: openEditTaskModal,
    delete: requestDelete,
    setState,
    setTaskRange,
    taskModal: {
      target: taskModalState,
      save: saveTask,
      close: closeTaskModal,
    },
    hoursModal: {
      target: hoursModalOpen ? selectedTask : null,
      open: openHoursModal,
      save: logHours,
      close: closeHoursModal,
    },
    confirmation: {
      action: confirmation,
      close: closeConfirmation,
    },
    actionError,
    calendarCacheRef,
  };
}
