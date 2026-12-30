import type { ComponentProps } from 'react';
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
import { readTable, seedTableRows } from '../../../../../tests/tableTestUtils';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import HoursModal, { type HoursModalProps } from '../../components/HoursModal/HoursModal';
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
const input = {
  staffId: entry.staffId, programId: entry.programId, category: entry.category,
  date: entry.date, hours: entry.hours, note: entry.note,
};
const tableKey = ['hours', 'table'];
const dashboardKey = ['hours', 'dashboard'];

describe('useHoursActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reloads the table and summaries after an entry is created', async () => {
    vi.mocked(setHours).mockResolvedValue(entry);
    const rendered = renderActions();

    act(() => rendered.result.current.add({}));
    expect(openModal).toHaveBeenLastCalledWith(HoursModal, expect.objectContaining({ context: {} }));
    await act(async () => (openModal.mock.lastCall?.[1] as HoursModalProps).onSave(input));

    expect(setHours).toHaveBeenCalledWith(input, undefined);
    expect(rendered.calendar.upsert).toHaveBeenLastCalledWith(entry);
    expect(readTable(rendered.client, tableKey).reloading).toBe(true);
    expect(rendered.client.getQueryState(dashboardKey)?.isInvalidated).toBe(true);
  });

  it('updates the row and reloads the summaries after an entry is edited', async () => {
    const saved = { ...entry, hours: 3, note: 'Updated planning' };
    const editInput = { ...input, hours: 3, note: 'Updated planning' };
    vi.mocked(setHours).mockResolvedValue(saved);
    const rendered = renderActions();

    act(() => rendered.result.current.edit(entry));
    expect(openModal).toHaveBeenLastCalledWith(HoursModal, expect.objectContaining({ entry }));
    const edit = openModal.mock.lastCall?.[1] as HoursModalProps;
    await act(async () => edit.onSave(editInput, edit.entry));

    expect(setHours).toHaveBeenCalledWith(editInput, entry.id);
    expect(rendered.calendar.upsert).toHaveBeenLastCalledWith(saved);
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [saved], reloading: false });
    expect(rendered.client.getQueryState(dashboardKey)?.isInvalidated).toBe(true);
  });

  it('removes the row, notifies the calendar and reloads the summaries after a delete', async () => {
    vi.mocked(deleteHours).mockResolvedValue(undefined);
    const rendered = renderActions();

    act(() => {
      rendered.result.current.edit(entry);
      rendered.result.current.delete(entry);
    });
    expect(openModal).toHaveBeenLastCalledWith(ConfirmModal, expect.objectContaining({ title: 'Delete logged hours' }));

    await act(async () => (openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>).onConfirm());

    expect(deleteHours).toHaveBeenCalledWith('entry-1');
    expect(rendered.calendar.remove).toHaveBeenCalledWith(entry);
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [], reloading: false });
    expect(rendered.client.getQueryState(dashboardKey)?.isInvalidated).toBe(true);
  });

  it('saves the full entry on a move and refreshes the table and summaries', async () => {
    vi.mocked(setHours).mockResolvedValue(entry);
    const rendered = renderActions();

    await act(async () => rendered.result.current.move({ ...entry, date: '2026-08-18' }, entry.date));

    expect(setHours).toHaveBeenCalledWith(input, entry.id);
    expect(rendered.calendar.upsert.mock.calls).toEqual([[entry]]);
    expect(readTable(rendered.client, tableKey).reloading).toBe(true);
    expect(rendered.client.getQueryState(dashboardKey)?.isInvalidated).toBe(true);
  });

  it('does not update the calendar after placement fails', async () => {
    vi.mocked(setHours).mockRejectedValue(new Error('move failed'));
    const rendered = renderActions();

    await act(async () => rendered.result.current.move(entry, '2026-08-18'));

    expect(rendered.calendar.upsert).not.toHaveBeenCalled();
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [entry], reloading: false });
    expect(rendered.result.current.actionError).toBe('Unable to move logged hours.');
  });

  it('does not reconcile failed save or delete actions', async () => {
    vi.mocked(setHours).mockRejectedValueOnce(new Error('save failed'));
    vi.mocked(deleteHours).mockRejectedValueOnce(new Error('delete failed'));
    const rendered = renderActions();

    act(() => rendered.result.current.edit(entry));
    const edit = openModal.mock.lastCall?.[1] as HoursModalProps;
    await act(async () => {
      await expect(edit.onSave(input, entry)).rejects.toThrow('save failed');
    });

    act(() => rendered.result.current.delete(entry));
    const confirmation = openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>;
    await act(async () => {
      await expect(confirmation.onConfirm()).rejects.toThrow('delete failed');
    });

    expect(rendered.calendar.upsert).not.toHaveBeenCalled();
    expect(rendered.calendar.remove).not.toHaveBeenCalled();
    expect(readTable(rendered.client, tableKey)).toEqual({ rows: [entry], reloading: false });
    expect(rendered.client.getQueryState(dashboardKey)?.isInvalidated).toBe(false);
  });
});

/** Renders actions with the entry loaded in the table and a mounted calendar spy. @example renderActions() // isolated mutation owner */
function renderActions() {
  const client = createTestQueryClient();
  seedTableRows(client, tableKey, [entry]);
  client.setQueryData(dashboardKey, {});
  const calendar = { upsert: vi.fn(), remove: vi.fn() };
  const rendered = renderHook(() => useHoursActions({
    hoursQueryKey: ['hours'],
    hoursTableQueryKey: tableKey,
  }), { wrapper: createQueryClientWrapper(client) });
  rendered.result.current.calendarCacheRef.current = calendar;
  return { ...rendered, client, calendar };
}
