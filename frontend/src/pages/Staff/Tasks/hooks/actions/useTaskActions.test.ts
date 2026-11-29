import type { QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteTask, setTask, updateTaskPlacement, updateTaskState } from '../../api/tasks.api';
import type { Task } from '../../types';
import { setHours } from '../../../Hours/api/hours.api';
import { makeHoursItem } from '../../../../../tests/factories/hours';
import { makeTask } from '../../../../../tests/factories/task';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import useTaskActions from './useTaskActions';

vi.mock('../../api/tasks.api', () => ({
  deleteTask: vi.fn(), setTask: vi.fn(), updateTaskPlacement: vi.fn(), updateTaskState: vi.fn(),
}));
vi.mock('../../../Hours/api/hours.api', () => ({ setHours: vi.fn() }));

const task = makeTask();

describe('useTaskActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uses narrow placement and status actions then synchronizes task consumers', async () => {
    const moved = { ...task, startDate: '2026-08-11', dueDate: '2026-08-13' };
    vi.mocked(updateTaskPlacement).mockResolvedValue(moved);
    const cancelled = { ...moved, state: 'cancelled' as const, status: 'cancelled' as const, statusLabel: 'Cancelled' };
    vi.mocked(updateTaskState).mockResolvedValue(cancelled);
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');

    let returnedTask: Task | null = null;
    await act(async () => {
      returnedTask = await rendered.result.current.setTaskRange(
        task, { start: '2026-08-11', end: '2026-08-13' }, 'move', 'staff-2',
      );
    });
    await act(async () => rendered.result.current.setState(moved, 'cancelled'));

    expect(updateTaskPlacement).toHaveBeenCalledWith('task-1', {
      startDate: '2026-08-11', dueDate: '2026-08-13', staffId: 'staff-2',
    });
    expect(updateTaskState).toHaveBeenCalledWith('task-1', 'cancelled');
    expect(rendered.onTaskSynced).toHaveBeenLastCalledWith(cancelled);
    expect(rendered.onTaskSynced).toHaveBeenCalledTimes(2);
    expect(rendered.calendar.upsert).toHaveBeenLastCalledWith(cancelled);
    expect(rendered.calendar.upsert).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'overview'] });
    expect(returnedTask).toEqual(moved);
  });

  it('reports focused action errors without synchronizing stale data', async () => {
    vi.mocked(updateTaskPlacement).mockRejectedValue(new Error('offline'));
    const rendered = renderActions();

    let returnedTask: Task | null | undefined;
    await act(async () => {
      returnedTask = await rendered.result.current.setTaskRange(
        task,
        { start: '2026-08-11', end: '2026-08-13' },
        'resize',
      );
    });

    expect(rendered.result.current.actionError).toBe('Unable to resize task.');
    expect(rendered.onTaskSynced).not.toHaveBeenCalled();
    expect(returnedTask).toBeNull();
  });

  it('blocks another action for the same task while one is pending', async () => {
    const moveRequest = deferred<Task>();
    vi.mocked(updateTaskPlacement).mockReturnValue(moveRequest.promise);
    const rendered = renderActions();
    const moved = { ...task, startDate: '2026-08-11', dueDate: '2026-08-13' };

    let moving!: Promise<Task | null>;
    act(() => {
      moving = rendered.result.current.setTaskRange(
        task,
        { start: '2026-08-11', end: '2026-08-13' },
        'move',
      );
    });

    expect(rendered.result.current.isTaskPending(task.id)).toBe(true);
    await act(async () => rendered.result.current.setState(task, 'completed'));
    expect(updateTaskState).not.toHaveBeenCalled();

    await act(async () => {
      moveRequest.resolve(moved);
      await moving;
    });
    expect(rendered.result.current.isTaskPending(task.id)).toBe(false);
    expect(rendered.onTaskSynced).toHaveBeenCalledExactlyOnceWith(moved);
  });

  it('deletes the task after confirmation, closes a matching edit modal, and notifies the page', async () => {
    vi.mocked(deleteTask).mockResolvedValue();
    const client = createTestQueryClient();
    const rendered = renderActions(client);
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    act(() => {
      rendered.result.current.edit(task);
      rendered.result.current.delete(task);
    });
    expect(rendered.result.current.confirmation.action?.title).toBe('Delete Task');

    await act(async () => rendered.result.current.confirmation.action!.onConfirm());

    expect(deleteTask).toHaveBeenCalledWith('task-1');
    expect(rendered.result.current.taskModal.target).toBeNull();
    expect(rendered.calendar.remove).toHaveBeenCalledWith('task-1');
    expect(rendered.onTaskRemoved).toHaveBeenCalledWith('task-1');
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['tasks', 'table'] });
  });

  it('does not reconcile failed status or deletion actions', async () => {
    vi.mocked(updateTaskState).mockRejectedValueOnce(new Error('state failed'));
    vi.mocked(deleteTask).mockRejectedValueOnce(new Error('delete failed'));
    const rendered = renderActions();

    await act(async () => rendered.result.current.setState(task, 'completed'));
    expect(rendered.result.current.actionError).toBe('Unable to update task status.');
    expect(rendered.onTaskSynced).not.toHaveBeenCalled();

    act(() => rendered.result.current.delete(task));
    await act(async () => {
      await expect(rendered.result.current.confirmation.action!.onConfirm()).rejects.toThrow('delete failed');
    });
    expect(rendered.onTaskRemoved).not.toHaveBeenCalled();
  });

  it('synchronizes authoritative hours and task state after logging', async () => {
    const savedHours = deferred<Awaited<ReturnType<typeof setHours>>>();
    vi.mocked(setHours).mockReturnValue(savedHours.promise);
    const updatedTask = makeTask({
      hoursLogged: 3.5,
      loggedHoursByDate: [{ date: '2026-08-18', hours: 3.5 }],
      state: 'completed',
      status: 'completed',
      statusLabel: 'Completed',
      completedAt: '2026-08-18T12:00:00Z',
    });
    const client = createTestQueryClient();
    const rendered = renderActions(client);
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');
    const input = {
      type: 'task' as const, staffId: 'staff-1', taskId: 'task-1', date: '2026-08-18', hours: 1, note: 'Prepared',
    };

    let saving!: Promise<void>;
    act(() => { saving = rendered.result.current.hoursModal.save(input, true); });

    await act(async () => {
      savedHours.resolve({ ...makeHoursItem(), updatedTasks: [updatedTask] });
      await saving;
    });

    expect(setHours).toHaveBeenCalledWith(input, undefined, true);
    expect(rendered.onTaskSynced).toHaveBeenCalledExactlyOnceWith(updatedTask);
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['tasks'] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['tasks', 'table'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'overview'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['hours', 'table'] });
  });

  it('does not synchronize a task when saving hours fails', async () => {
    vi.mocked(setHours).mockRejectedValue(new Error('Save failed'));
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');

    await act(async () => {
      await expect(rendered.result.current.hoursModal.save({
        type: 'task', staffId: 'staff-1', taskId: 'task-1', date: '2026-08-18', hours: 1, note: 'Prepared',
      })).rejects.toThrow('Save failed');
    });

    expect(rendered.onTaskSynced).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('saves created and edited tasks through the page action owner and invalidates or replaces accordingly', async () => {
    vi.mocked(setTask).mockResolvedValue(task);
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');
    const input = {
      title: task.title, details: task.details, category: task.category, programId: task.programId,
      startDate: task.startDate, dueDate: task.dueDate, staffId: task.staffId,
    };

    act(() => rendered.result.current.add({}));
    await act(async () => rendered.result.current.taskModal.save(input));

    expect(setTask).toHaveBeenLastCalledWith(input, undefined);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'table'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'overview'] });

    invalidate.mockClear();
    act(() => rendered.result.current.edit(task));
    await act(async () => rendered.result.current.taskModal.save(input));

    expect(setTask).toHaveBeenLastCalledWith(input, task.id);
    expect(rendered.onTaskSynced).toHaveBeenLastCalledWith(task);
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['tasks', 'table'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'overview'] });
  });

  it('reports an unavailable task projection without rejecting the saved hours', async () => {
    vi.mocked(setHours).mockResolvedValue(makeHoursItem());
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');

    await act(async () => {
      await expect(rendered.result.current.hoursModal.save({
        type: 'task', staffId: 'staff-1', taskId: 'task-1', date: '2026-08-18', hours: 1, note: 'Prepared',
      })).resolves.toBeUndefined();
    });

    expect(setHours).toHaveBeenCalledOnce();
    expect(rendered.result.current.actionError).toBe('Hours saved, but task details could not be refreshed. Reload the page to see the updated task.');
    expect(rendered.onTaskSynced).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['tasks'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['hours', 'table'] });
  });

  it('closes the hours dialog when task selection clears and keeps it closed on reselection', () => {
    const client = createTestQueryClient();
    const { result, rerender } = renderHook(
      ({ selectedTask }: { selectedTask: Task | null }) => useTaskActions({
        taskQueryKey: ['tasks'], taskTableQueryKey: ['tasks', 'table'], hoursQueryKey: ['hours'],
        selectedTask,
      }),
      { initialProps: { selectedTask: task as Task | null }, wrapper: createQueryClientWrapper(client) },
    );

    act(() => result.current.hoursModal.open());
    expect(result.current.hoursModal.target).toEqual(task);

    rerender({ selectedTask: null });
    expect(result.current.hoursModal.target).toBeNull();

    rerender({ selectedTask: task });
    expect(result.current.hoursModal.target).toBeNull();
  });
});

/** Supplies controlled async completion. @example const request = deferred<Task>() // resolve after starting the action */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

/** Renders actions with a fresh account cache, mounted calendar spy, and selection callbacks. @example renderActions() // isolated mutation owner */
function renderActions(client: QueryClient = createTestQueryClient()) {
  const onTaskRemoved = vi.fn();
  const onTaskSynced = vi.fn();
  const calendar = { upsert: vi.fn(), remove: vi.fn() };
  const result = renderHook(() => useTaskActions({
    taskQueryKey: ['tasks'], taskTableQueryKey: ['tasks', 'table'], hoursQueryKey: ['hours'],
    onTaskRemoved,
    onTaskSynced,
  }), { wrapper: createQueryClientWrapper(client) });
  result.result.current.calendarCacheRef.current = calendar;
  return {
    ...result,
    client,
    calendar,
    onTaskRemoved,
    onTaskSynced,
  };
}
