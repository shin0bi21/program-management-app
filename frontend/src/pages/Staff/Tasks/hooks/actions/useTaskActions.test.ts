import type { ComponentProps } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteTask, setTask, setTaskStatus } from '../../api/tasks.api';
import { makeTask } from '../../../../../tests/factories/task';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { readTable, seedTableRows } from '../../../../../tests/tableTestUtils';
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
const input = {
  title: task.title, details: task.details, category: task.category, programId: task.programId,
  startDate: task.startDate, dueDate: task.dueDate, staffId: task.staffId,
};
const tableKey = ['tasks', 'table', { statuses: [] }];
const openTableKey = ['tasks', 'table', { statuses: ['open'] }];
const closedTableKey = ['tasks', 'table', { statuses: ['closed'] }];
const overviewKey = ['tasks', 'overview'];

describe('useTaskActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reloads the table and overview after a task is created', async () => {
    vi.mocked(setTask).mockResolvedValue(task);
    const rendered = renderActions();

    act(() => rendered.result.current.add({}));
    await act(async () => (openModal.mock.lastCall?.[1] as TaskModalProps).onSave(input));

    expect(setTask).toHaveBeenCalledWith(input, undefined);
    expect(readTable(rendered.client, tableKey).reloading).toBe(true);
    expect(rendered.client.getQueryState(overviewKey)?.isInvalidated).toBe(true);
  });

  it('updates the row and reloads the overview after a task is edited', async () => {
    const saved = { ...task, title: 'Updated workshop' };
    vi.mocked(setTask).mockResolvedValue(saved);
    const rendered = renderActions();

    act(() => rendered.result.current.edit(task));
    await act(async () => {
      const opening = openModal.mock.lastCall?.[1] as TaskModalProps;
      await opening.onSave(input, opening.task);
    });

    expect(setTask).toHaveBeenCalledWith(input, task.id);
    expect(rendered.onTaskSynced).toHaveBeenLastCalledWith(saved);
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [saved], reloading: false });
    expect(rendered.client.getQueryState(overviewKey)?.isInvalidated).toBe(true);
  });

  it('saves the full task on a move, then updates its rows and reloads the filtered tables on a status change', async () => {
    const moved = { ...task, startDate: '2026-08-11', dueDate: '2026-08-13' };
    vi.mocked(setTask).mockResolvedValue(moved);
    const closed = { ...moved, status: 'closed' as const, schedule: null, scheduleLabel: null, statusLabel: 'Closed' };
    vi.mocked(setTaskStatus).mockResolvedValue(closed);
    const rendered = renderActions();
    seedTableRows(rendered.client, openTableKey, [task]);
    seedTableRows(rendered.client, closedTableKey, []);

    let returnedTask: Task | null = null;
    await act(async () => {
      returnedTask = await rendered.result.current.setTaskRange(
        task, { start: '2026-08-11', end: '2026-08-13' }, 'move', 'staff-2',
      );
    });
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [moved], reloading: false });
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
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [closed], reloading: false });
    expect(readTable(rendered.client, openTableKey).reloading).toBe(true);
    expect(readTable(rendered.client, closedTableKey).reloading).toBe(true);
    expect(rendered.client.getQueryState(overviewKey)?.isInvalidated).toBe(true);
    expect(returnedTask).toEqual(moved);
  });

  it('removes the row and notifies the page after a confirmed delete', async () => {
    vi.mocked(deleteTask).mockResolvedValue();
    const rendered = renderActions();

    act(() => {
      rendered.result.current.edit(task);
      rendered.result.current.delete(task);
    });
    expect(openModal).toHaveBeenLastCalledWith(ConfirmModal, expect.objectContaining({ title: 'Delete Task' }));

    await act(async () => (openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>).onConfirm());

    expect(deleteTask).toHaveBeenCalledWith('task-1');
    expect(rendered.calendar.remove).toHaveBeenCalledWith(task);
    expect(rendered.onTaskRemoved).toHaveBeenCalledWith('task-1');
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [], reloading: false });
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
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [task], reloading: false });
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
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [task], reloading: false });
  });
});

/** Renders actions with the task loaded in the table, a mounted calendar spy, and selection callbacks. @example renderActions() // isolated mutation owner */
function renderActions() {
  const client = createTestQueryClient();
  seedTableRows(client, tableKey, [task]);
  client.setQueryData(overviewKey, {});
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
