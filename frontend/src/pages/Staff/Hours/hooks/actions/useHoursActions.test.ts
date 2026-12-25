import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  deleteHours,
  setHours,
} from '../../api/hours.api';
import { makeHoursItem } from '../../../../../tests/factories/hours';
import {
  createQueryClientWrapper,
  createTestQueryClient,
} from '../../../../../tests/queryClientTestUtils';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import HoursModal, { type HoursModalData } from '../../components/HoursModal/HoursModal';
import useHoursActions from './useHoursActions';

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

vi.mock('../../api/hours.api', () => ({
  deleteHours: vi.fn(),
  setHours: vi.fn(),
}));

const entry = makeHoursItem({
  id: 'entry-1', hours: 2, note: 'Planning',
});

describe('useHoursActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('refreshes creation membership and replaces saved rows after editing', async () => {
    const edited = { ...entry, hours: 3, note: 'Updated planning' };
    vi.mocked(setHours)
      .mockResolvedValueOnce(entry)
      .mockResolvedValueOnce(edited);
    const rendered = renderActions();
    const tableKey = ['hours', 'table', 'default'] as const;
    rendered.client.setQueryData(tableKey, {
      pages: [{ rows: [entry], nextCursor: null }],
      pageParams: [null],
    });
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');
    const input = {
      staffId: 'staff-1', date: '2026-08-19', hours: 2, note: 'Planning',
      programId: entry.programId, category: entry.category,
    };

    act(() => rendered.result.current.add({}));
    expect(openModal).toHaveBeenLastCalledWith(HoursModal, expect.objectContaining({ context: {} }));

    await act(async () => (openModal.mock.lastCall?.[1] as HoursModalData).onSave(input));
    expect(setHours).toHaveBeenLastCalledWith(input, undefined);
    expect(rendered.calendar.upsert).toHaveBeenLastCalledWith(entry);
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['hours', 'table'], ['hours', 'dashboard'],
    ]);
    invalidate.mockClear();

    act(() => rendered.result.current.edit(entry));
    expect(openModal).toHaveBeenLastCalledWith(HoursModal, expect.objectContaining({ item: entry }));

    const edit = openModal.mock.lastCall?.[1] as HoursModalData;
    await act(async () => edit.onSave({
      staffId: entry.staffId,
      programId: entry.programId,
      category: entry.category,
      date: entry.date,
      hours: 3,
      note: 'Updated planning',
    }, edit.item));

    expect(setHours).toHaveBeenLastCalledWith({
      staffId: entry.staffId,
      programId: entry.programId,
      category: entry.category,
      date: entry.date,
      hours: 3,
      note: 'Updated planning',
    }, 'entry-1');
    expect(rendered.calendar.upsert).toHaveBeenLastCalledWith(edited);
    expect(rendered.client.getQueryData(tableKey)).toEqual({
      pages: [{ rows: [edited], nextCursor: null }],
      pageParams: [null],
    });
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['hours', 'dashboard'],
    ]);
  });

  it('notifies the calendar after deletion and refreshes related summaries', async () => {
    vi.mocked(deleteHours).mockResolvedValue(undefined);
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');

    act(() => {
      rendered.result.current.edit(entry);
      rendered.result.current.delete(entry);
    });
    expect(openModal).toHaveBeenLastCalledWith(ConfirmModal, expect.objectContaining({ title: 'Delete logged hours' }));

    await act(async () => (openModal.mock.lastCall?.[1] as ConfirmAction).onConfirm());

    expect(deleteHours).toHaveBeenCalledWith('entry-1');
    expect(rendered.calendar.remove).toHaveBeenCalledWith('entry-1');
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['hours', 'dashboard'],
    ]);
  });

  it('updates saved placement and refreshes the table and summaries', async () => {
    vi.mocked(setHours).mockResolvedValue(entry);
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');
    const stale = { ...entry, date: '2026-08-18', note: 'Stale note' };

    await act(async () => rendered.result.current.move(stale, entry.date));

    expect(setHours).toHaveBeenCalledWith({ date: entry.date }, stale.id);
    expect(rendered.calendar.upsert.mock.calls).toEqual([
      [{ ...stale, date: entry.date }],
      [entry],
    ]);
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['hours', 'dashboard'],
    ]);
  });

  it('restores an optimistic move after placement fails', async () => {
    vi.mocked(setHours).mockRejectedValue(new Error('move failed'));
    const rendered = renderActions();
    const item = makeHoursItem({ id: 'entry-1', date: '2026-08-18' });

    await act(async () => rendered.result.current.move(item, '2026-08-19'));

    expect(rendered.calendar.upsert.mock.calls).toEqual([
      [{ ...item, date: '2026-08-19' }],
      [item],
    ]);
    expect(rendered.result.current.actionError).toBe(
      'Unable to move logged hours. The hours were returned to their original day.',
    );
  });

  it('does not reconcile failed save or delete actions', async () => {
    vi.mocked(setHours).mockRejectedValueOnce(new Error('save failed'));
    vi.mocked(deleteHours).mockRejectedValueOnce(new Error('delete failed'));
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');
    const item = makeHoursItem({ id: 'entry-1' });
    const input = {
      staffId: 'staff-1',
      programId: item.programId,
      category: 'planning_prep' as const,
      date: '2026-08-19',
      hours: 1,
      note: 'Planning',
    };

    act(() => rendered.result.current.edit(item));
    const edit = openModal.mock.lastCall?.[1] as HoursModalData;
    await act(async () => {
      await expect(edit.onSave(input, item)).rejects.toThrow('save failed');
    });

    act(() => rendered.result.current.delete(item));
    const confirmation = openModal.mock.lastCall?.[1] as ConfirmAction;
    await act(async () => {
      await expect(confirmation.onConfirm()).rejects.toThrow('delete failed');
    });

    expect(rendered.calendar.upsert).not.toHaveBeenCalled();
    expect(rendered.calendar.remove).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('patches a single field in place and reconciles related summaries', async () => {
    const edited = { ...entry, note: 'Inline edit' };
    vi.mocked(setHours).mockResolvedValueOnce(edited);
    const rendered = renderActions();
    const tableKey = ['hours', 'table', 'default'] as const;
    rendered.client.setQueryData(tableKey, {
      pages: [{ rows: [entry], nextCursor: null }],
      pageParams: [null],
    });
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');

    await act(async () => rendered.result.current.patch(entry, { note: 'Inline edit' }));

    expect(setHours).toHaveBeenCalledExactlyOnceWith({ note: 'Inline edit' }, 'entry-1');
    expect(rendered.calendar.upsert).toHaveBeenCalledExactlyOnceWith(edited);
    expect(rendered.client.getQueryData(tableKey)).toEqual({
      pages: [{ rows: [edited], nextCursor: null }],
      pageParams: [null],
    });
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['hours', 'dashboard'],
    ]);
  });

  it('keeps inline date patches in place and reloads the table when staff changes', async () => {
    const movedDate = { ...entry, date: '2026-08-20' };
    const reassigned = { ...movedDate, staffId: 'staff-2' };
    vi.mocked(setHours)
      .mockResolvedValueOnce(movedDate)
      .mockResolvedValueOnce(reassigned);
    const rendered = renderActions();
    const tableKey = ['hours', 'table', 'default'] as const;
    rendered.client.setQueryData(tableKey, {
      pages: [{ rows: [entry], nextCursor: null }],
      pageParams: [null],
    });
    const invalidate = vi.spyOn(rendered.client, 'invalidateQueries');

    await act(async () => rendered.result.current.patch(entry, { date: '2026-08-20' }));
    expect(rendered.client.getQueryData(tableKey)).toEqual({
      pages: [{ rows: [movedDate], nextCursor: null }],
      pageParams: [null],
    });
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['hours', 'dashboard'],
    ]);

    invalidate.mockClear();
    await act(async () => rendered.result.current.patch(movedDate, { staffId: 'staff-2' }));
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['hours', 'table'],
      ['hours', 'dashboard'],
    ]);
  });
});

/** Renders actions with a fresh account cache and mounted calendar spy. @example renderActions() // isolated mutation owner */
function renderActions() {
  const client = createTestQueryClient();
  const calendar = { upsert: vi.fn(), remove: vi.fn() };
  const rendered = renderHook(() => useHoursActions({
    hoursQueryKey: ['hours'],
    hoursTableQueryKey: ['hours', 'table'],
  }), { wrapper: createQueryClientWrapper(client) });
  rendered.result.current.calendarCacheRef.current = calendar;
  return { ...rendered, client, calendar };
}
