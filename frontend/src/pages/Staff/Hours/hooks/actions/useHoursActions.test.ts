import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  deleteHours,
  setHours,
} from '../../api/hours.api';
import { makeTask } from '../../../../../tests/factories/task';
import { makeHoursItem } from '../../../../../tests/factories/hours';
import {
  createQueryClientWrapper,
  createTestQueryClient,
} from '../../../../../tests/queryClientTestUtils';
import useHoursActions from './useHoursActions';

vi.mock('../../api/hours.api', () => ({
  deleteHours: vi.fn(),
  setHours: vi.fn(),
}));

/** Supplies controlled async completion. @example const request = deferred<Task>() // resolve after starting the action */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/** Renders actions with a fresh account cache and mounted calendar spy. @example renderActions() // isolated mutation owner */
function renderActions() {
  const client = createTestQueryClient();
  const calendar = { upsert: vi.fn(), remove: vi.fn() };
  const rendered = renderHook(() => useHoursActions({
    hoursQueryKey: ['hours'],
    hoursTableQueryKey: ['hours', 'table'],
    taskQueryKey: ['tasks'],
  }), { wrapper: createQueryClientWrapper(client) });
  rendered.result.current.calendarCacheRef.current = calendar;
  return { ...rendered, client, calendar };
}

const entry = makeHoursItem({
  id: 'entry-1', taskId: 'task-1', taskTitle: 'Prepare workshop', hours: 2, note: 'Planning',
});

const updatedTask = makeTask({ hoursLogged: 2 });
const saved = { ...entry, updatedTasks: [updatedTask] };

describe('useHoursActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('refreshes creation membership and replaces saved rows after editing', async () => {
    const edited = { ...entry, hours: 3, note: 'Updated planning' };
    vi.mocked(setHours)
      .mockResolvedValueOnce(saved)
      .mockResolvedValueOnce({ ...edited, updatedTasks: [updatedTask] });
    const rendered = renderActions();
    const tableKey = ['hours', 'table', 'default'] as const;
    rendered.client.setQueryData(tableKey, {
      pages: [{ rows: [entry], nextCursor: null }],
      pageParams: [null],
    });
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');
    const input = {
      type: 'task' as const, staffId: 'staff-1', taskId: 'task-1', date: '2026-08-19', hours: 2, note: 'Planning',
    };

    act(() => rendered.result.current.add({ type: 'task' }));
    expect(rendered.result.current.modal.target).toEqual({ mode: 'add', context: { type: 'task' } });

    await act(async () => rendered.result.current.modal.save(input, false));
    expect(setHours).toHaveBeenLastCalledWith(input, undefined, false);
    expect(rendered.calendar.upsert).toHaveBeenLastCalledWith(entry);
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['hours', 'table'], ['tasks', 'overview'], ['tasks', 'hours-options'], ['hours', 'dashboard'],
    ]);
    invalidate.mockClear();

    act(() => rendered.result.current.edit(entry));
    expect(rendered.result.current.modal.target).toEqual({ mode: 'edit', item: entry });

    await act(async () => rendered.result.current.modal.save({ ...input, hours: 3, note: 'Updated planning' }, false));

    expect(setHours).toHaveBeenLastCalledWith({ ...input, hours: 3, note: 'Updated planning' }, 'entry-1');
    expect(rendered.calendar.upsert).toHaveBeenLastCalledWith(edited);
    expect(rendered.client.getQueryData(tableKey)).toEqual({
      pages: [{ rows: [edited], nextCursor: null }],
      pageParams: [null],
    });
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['tasks', 'overview'], ['tasks', 'hours-options'], ['hours', 'dashboard'],
    ]);
  });

  it('notifies the calendar after deletion, closes a matching edit modal, and refreshes related summaries', async () => {
    vi.mocked(deleteHours).mockResolvedValue({ message: 'deleted', updatedTasks: [updatedTask] });
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');

    act(() => {
      rendered.result.current.edit(entry);
      rendered.result.current.delete(entry);
    });
    expect(rendered.result.current.confirmation.action?.title).toBe('Delete logged hours');

    await act(async () => rendered.result.current.confirmation.action!.onConfirm());

    expect(deleteHours).toHaveBeenCalledWith('entry-1');
    expect(rendered.result.current.modal.target).toBeNull();
    expect(rendered.calendar.remove).toHaveBeenCalledWith('entry-1');
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['hours', 'dashboard'], ['tasks', 'overview'], ['tasks', 'hours-options'],
    ]);
  });

  it('blocks another action for the same entry while one is pending', async () => {
    const moveRequest = deferred<typeof saved>();
    vi.mocked(setHours).mockReturnValue(moveRequest.promise);
    const rendered = renderActions();
    const item = makeHoursItem({ id: 'entry-1', taskId: 'task-1' });
    const input = {
      type: 'task' as const,
      staffId: 'staff-1',
      taskId: 'task-1',
      date: '2026-08-19',
      hours: 3,
      note: 'Updated planning',
    };

    act(() => rendered.result.current.edit(item));

    let moving!: Promise<void>;
    act(() => {
      moving = rendered.result.current.move(item, '2026-08-19');
    });

    expect(rendered.result.current.isItemPending(item.id)).toBe(true);
    await act(async () => {
      await expect(rendered.result.current.modal.save(input, false))
        .rejects.toThrow('Hours entry is being updated. Try again.');
    });
    expect(setHours).toHaveBeenCalledExactlyOnceWith({ date: '2026-08-19' }, 'entry-1');

    await act(async () => {
      moveRequest.resolve(saved);
      await moving;
    });

    expect(rendered.result.current.isItemPending(item.id)).toBe(false);
  });

  it('updates saved placement and refreshes related summaries', async () => {
    vi.mocked(setHours).mockResolvedValue(saved);
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');
    const stale = { ...entry, date: '2026-08-18', note: 'Stale note' };

    await act(async () => rendered.result.current.move(stale, saved.date));

    expect(rendered.calendar.upsert.mock.calls).toEqual([
      [{ ...stale, date: saved.date }],
      [entry],
    ]);
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['tasks', 'overview'], ['tasks', 'hours-options'], ['hours', 'dashboard'],
    ]);
  });

  it('restores an optimistic move and releases the entry after placement fails', async () => {
    vi.mocked(setHours).mockRejectedValue(new Error('move failed'));
    const rendered = renderActions();
    const item = makeHoursItem({ id: 'entry-1', date: '2026-08-18' });

    await act(async () => rendered.result.current.move(item, '2026-08-19'));

    expect(rendered.calendar.upsert.mock.calls).toEqual([
      [{ ...item, date: '2026-08-19' }],
      [item],
    ]);
    expect(rendered.result.current.moveError).toBe(
      'Unable to move logged hours. The hours were returned to their original day.',
    );
    expect(rendered.result.current.isItemPending(item.id)).toBe(false);
  });

  it('does not reconcile failed save or delete actions', async () => {
    vi.mocked(setHours).mockRejectedValueOnce(new Error('save failed'));
    vi.mocked(deleteHours).mockRejectedValueOnce(new Error('delete failed'));
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');
    const item = makeHoursItem({ id: 'entry-1', taskId: 'task-1' });
    const input = {
      type: 'task' as const,
      staffId: 'staff-1',
      taskId: 'task-1',
      date: '2026-08-19',
      hours: 1,
      note: 'Planning',
    };

    act(() => {
      rendered.result.current.edit(item);
      rendered.result.current.delete(item);
    });

    await act(async () => {
      await expect(rendered.result.current.modal.save(input, false)).rejects.toThrow('save failed');
    });
    await act(async () => {
      await expect(rendered.result.current.confirmation.action!.onConfirm()).rejects.toThrow('delete failed');
    });

    expect(rendered.calendar.upsert).not.toHaveBeenCalled();
    expect(rendered.calendar.remove).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });
});
