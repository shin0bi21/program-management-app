import type { ComponentProps } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { readTable, seedTableRows } from '../../../../../tests/tableTestUtils';
import { makeProgramSession } from '../../../../../tests/factories/session';
import type ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import type { SessionAttendanceModalProps } from '../../components/SessionAttendanceModal/SessionAttendanceModal';
import type { SessionModalProps } from '../../components/SessionModal/SessionModal';
import useSessionActions from './useSessionActions';

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

const api = vi.hoisted(() => ({
  deleteSession: vi.fn(),
  setSession: vi.fn(),
  setSessionAttendance: vi.fn(),
}));
vi.mock('../../api/sessions.api', () => ({
  deleteSession: api.deleteSession,
  setSession: api.setSession,
  setSessionAttendance: api.setSessionAttendance,
}));

const session = makeProgramSession();
const fields = {
  programId: session.programId, sessionType: session.sessionType, title: 'Workshop', date: session.date,
  startTime: session.startTime, endTime: session.endTime, description: session.description,
};
const tableKey = ['sessions', 'table'];
const rosterKey = ['sessions', session.id, 'roster'];

describe('useSessionActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reloads the table and rebuilds the calendar after a session is created', async () => {
    const { result, client } = renderActions();
    api.setSession.mockResolvedValue(session);

    act(() => result.current.add({ programId: 'program-1' }));
    const editor = openModal.mock.lastCall?.[1] as SessionModalProps;
    expect(editor.context).toEqual({ programId: 'program-1' });
    await act(async () => { await editor.onSave(fields); });

    expect(api.setSession).toHaveBeenCalledWith(fields, undefined);
    expect(readTable(client, tableKey).reloading).toBe(true);
    expect(result.current.calendarRevision).toBe(1);
  });

  it('updates the row, calendar and selection after a session is edited', async () => {
    const saved = { ...session, title: 'Updated' };
    const { result, client, calendar, onSessionSynced } = renderActions();
    api.setSession.mockResolvedValue(saved);

    act(() => result.current.edit(session));
    const editor = openModal.mock.lastCall?.[1] as SessionModalProps;
    expect(editor.session).toEqual(session);
    const editFields = { ...fields, title: 'Updated' };
    await act(async () => { await editor.onSave(editFields, session); });

    expect(api.setSession).toHaveBeenCalledWith(editFields, session.id);
    expect(calendar.upsert).toHaveBeenCalledWith(saved);
    expect(onSessionSynced).toHaveBeenCalledWith(saved);
    expect(readTable(client, tableKey)).toEqual({ rows: [saved], reloading: false });
    expect(result.current.calendarRevision).toBe(0);
  });

  it('updates the table, calendar, selection and roster after a move to another date', async () => {
    const saved = {
      ...session, title: 'Changed after the client read', cycle: 'Winter', cycleId: 'cycle-2',
      date: '2027-01-12', startTime: '13:00', endTime: '15:00',
    };
    const { result, client, calendar, onSessionSynced } = renderActions();
    api.setSession.mockResolvedValue(saved);

    await act(async () => { await result.current.move(session, '2027-01-12'); });

    expect(api.setSession).toHaveBeenCalledExactlyOnceWith({
      programId: session.programId, sessionType: session.sessionType, title: session.title, date: '2027-01-12',
      startTime: session.startTime, endTime: session.endTime, description: session.description,
    }, session.id);
    expect(readTable(client, tableKey)).toEqual({ rows: [saved], reloading: true });
    expect(calendar.upsert).toHaveBeenCalledWith(saved);
    expect(onSessionSynced).toHaveBeenCalledWith(saved);
    expect(client.getQueryState(rosterKey)?.isInvalidated).toBe(true);
    expect(result.current.calendarRevision).toBe(0);
  });

  it('keeps failed moves unchanged and records the move error', async () => {
    const { result, client, calendar, onSessionSynced } = renderActions();
    api.setSession.mockRejectedValueOnce(new Error('Session has already started'));

    await act(async () => { expect(await result.current.move(session, '2027-01-12')).toBeNull(); });

    expect(result.current.actionError).toBe('Session has already started');
    expect(calendar.upsert).not.toHaveBeenCalled();
    expect(onSessionSynced).not.toHaveBeenCalled();
    expect(readTable(client, tableKey)).toEqual({ rows: [session], reloading: false });
  });

  it('saves attendance and reloads only the opened session roster', async () => {
    const { result, client } = renderActions();
    const roster = [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Lee', status: 'present' as const, notes: null }];
    api.setSessionAttendance.mockResolvedValue(undefined);

    act(() => result.current.openAttendance(session, roster));
    const editor = openModal.mock.lastCall?.[1] as SessionAttendanceModalProps;
    expect(editor).toMatchObject({ session, roster });

    await act(async () => {
      await editor.onSave([{ youthId: 'youth-1', status: 'present', notes: null }]);
    });

    expect(api.setSessionAttendance).toHaveBeenCalledWith(session.id, [{ youthId: 'youth-1', status: 'present', notes: null }]);
    expect(client.getQueryState(rosterKey)?.isInvalidated).toBe(true);
    expect(readTable(client, tableKey).reloading).toBe(false);
    expect(result.current.calendarRevision).toBe(0);
  });

  it('removes deleted rows without rebuilding the calendar buffer', async () => {
    const { result, client, calendar, onSessionRemoved } = renderActions();
    api.deleteSession.mockResolvedValue(undefined);

    act(() => result.current.delete(session));
    await act(() => (openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>).onConfirm());

    expect(calendar.remove).toHaveBeenCalledWith(session);
    expect(onSessionRemoved).toHaveBeenCalledWith(session.id);
    expect(readTable(client, tableKey)).toEqual({ rows: [], reloading: false });
    expect(result.current.calendarRevision).toBe(0);
  });

  it('preserves selection and calendar state when deletion fails', async () => {
    const { result, client, onSessionRemoved, calendar } = renderActions();
    api.deleteSession.mockRejectedValueOnce(new Error('Delete failed'));

    act(() => result.current.delete(session));
    await act(async () => { await expect((openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>).onConfirm()).rejects.toThrow('Delete failed'); });

    expect(onSessionRemoved).not.toHaveBeenCalled();
    expect(calendar.remove).not.toHaveBeenCalled();
    expect(readTable(client, tableKey)).toEqual({ rows: [session], reloading: false });
  });
});

/**
 * Mounts session actions with the session and its roster loaded in an isolated query cache, and calendar callbacks.
 * @example renderActions() // actions and their selected-context callbacks
 */
function renderActions() {
  const client = createTestQueryClient();
  seedTableRows(client, tableKey, [session]);
  client.setQueryData(rosterKey, []);
  const onSessionSynced = vi.fn<Parameters<typeof useSessionActions>[0]['onSessionSynced']>();
  const onSessionRemoved = vi.fn<Parameters<typeof useSessionActions>[0]['onSessionRemoved']>();
  const hook = renderHook(() => useSessionActions({
    sessionQueryKey: ['sessions'],
    sessionTableQueryKey: tableKey,
    onSessionRemoved,
    onSessionSynced,
  }), {
    wrapper: createQueryClientWrapper(client),
  });
  const calendar = { upsert: vi.fn(), remove: vi.fn() };
  hook.result.current.calendarCacheRef.current = calendar;
  return { ...hook, client, onSessionSynced, onSessionRemoved, calendar };
}
