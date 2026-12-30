import type { ComponentProps } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteTask, setTask, setTaskStatus } from '../../api/tasks.api';
import { makeTask } from '../../../../../tests/factories/task';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import type { TaskModalProps } from '../../components/TaskModal/TaskModal';
import useTaskActions from './useTaskActions';
import type { Task } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

vi.mock('../../api/tasks.api', () => ({
  deleteTask: vi.fn(), setTask: vi.fn(), setTaskStatus: vi.fn(),
}));

const task = makeTask();

describe('useTaskActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('saves the full task on a move, changes status, and synchronizes task consumers', async () => {
    const moved = { ...task, startDate: '2026-08-11', dueDate: '2026-08-13' };
    vi.mocked(setTask).mockResolvedValue(moved);
    const closed = { ...moved, status: 'closed' as const, schedule: null, scheduleLabel: null, statusLabel: 'Closed' };
    vi.mocked(setTaskStatus).mockResolvedValue(closed);
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');

    let returnedTask: Task | null = null;
    await act(async () => {
      returnedTask = await rendered.result.current.setTaskRange(
        task, { start: '2026-08-11', end: '2026-08-13' }, 'move', 'staff-2',
      );
    });
    await act(async () => rendered.result.current.setStatus(moved, 'closed'));

    expect(setTask).toHaveBeenCalledWith({
      title: task.title, details: task.details, programId: task.programId, category: task.category,
      startDate: '2026-08-11', dueDate: '2026-08-13', staffId: 'staff-2',
    }, 'task-1');
    expect(setTaskStatus).toHaveBeenCalledWith('task-1', 'closed');
    expect(rendered.onTaskSynced).toHaveBeenLastCalledWith(closed);
    expect(rendered.onTaskSynced).toHaveBeenCalledTimes(2);
    expect(rendered.calendar.upsert).toHaveBeenLastCalledWith(closed);
    expect(rendered.calendar.upsert).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'overview'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'table', { statuses: ['open'] }] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'table', { statuses: ['closed'] }] });
    expect(returnedTask).toEqual(moved);
  });

  it('reports focused action errors without synchronizing stale data', async () => {
    vi.mocked(setTask).mockRejectedValue(new Error('offline'));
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

  it('deletes the task after confirmation and notifies the page', async () => {
    vi.mocked(deleteTask).mockResolvedValue();
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');

    act(() => {
      rendered.result.current.edit(task);
      rendered.result.current.delete(task);
    });
    expect(openModal).toHaveBeenLastCalledWith(ConfirmModal, expect.objectContaining({ title: 'Delete Task' }));

    await act(async () => (openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>).onConfirm());

    expect(deleteTask).toHaveBeenCalledWith('task-1');
    expect(rendered.calendar.remove).toHaveBeenCalledWith(task);
    expect(rendered.onTaskRemoved).toHaveBeenCalledWith('task-1');
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['tasks', 'table'] });
  });

  it('does not reconcile failed status or deletion actions', async () => {
    vi.mocked(setTaskStatus).mockRejectedValueOnce(new Error('status failed'));
    vi.mocked(deleteTask).mockRejectedValueOnce(new Error('delete failed'));
    const rendered = renderActions();

    await act(async () => rendered.result.current.setStatus(task, 'closed'));
    expect(rendered.result.current.actionError).toBe('Unable to update task status.');
    expect(rendered.onTaskSynced).not.toHaveBeenCalled();

    act(() => rendered.result.current.delete(task));
    await act(async () => {
      await expect((openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>).onConfirm()).rejects.toThrow('delete failed');
    });
    expect(rendered.onTaskRemoved).not.toHaveBeenCalled();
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
    await act(async () => {
      const opening = openModal.mock.lastCall?.[1] as TaskModalProps;
      await opening.onSave(input, opening.task);
    });

    expect(setTask).toHaveBeenLastCalledWith(input, undefined);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'table'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'overview'] });

    invalidate.mockClear();
    act(() => rendered.result.current.edit(task));
    await act(async () => {
      const opening = openModal.mock.lastCall?.[1] as TaskModalProps;
      await opening.onSave(input, opening.task);
    });

    expect(setTask).toHaveBeenLastCalledWith(input, task.id);
    expect(rendered.onTaskSynced).toHaveBeenLastCalledWith(task);
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['tasks', 'table'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['tasks', 'overview'] });
  });

});

/** Renders actions with a fresh account cache, mounted calendar spy, and selection callbacks. @example renderActions() // isolated mutation owner */
function renderActions(client: QueryClient = createTestQueryClient()) {
  const onTaskRemoved = vi.fn<Parameters<typeof useTaskActions>[0]['onTaskRemoved']>();
  const onTaskSynced = vi.fn<Parameters<typeof useTaskActions>[0]['onTaskSynced']>();
  const calendar = { upsert: vi.fn(), remove: vi.fn() };
  const result = renderHook(() => useTaskActions({
    taskQueryKey: ['tasks'], taskTableQueryKey: ['tasks', 'table'],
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
