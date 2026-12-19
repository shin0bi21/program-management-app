import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeProgramSession } from '../../../../../tests/factories/session';
import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import type { SessionAttendanceModalProps } from '../../components/SessionAttendanceModal/SessionAttendanceModal';
import type { SessionModalProps } from '../../components/SessionModal/SessionModal';
import useSessionActions from './useSessionActions';

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

const api = vi.hoisted(() => ({ deleteSession: vi.fn(), setSession: vi.fn(), setSessionAttendance: vi.fn() }));
vi.mock('../../api/sessions.api', () => ({
  deleteSession: api.deleteSession,
  setSession: api.setSession,
  setSessionAttendance: api.setSessionAttendance,
}));

describe('useSessionActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reconciles a move into another cycle across loaded views and summaries', async () => {
    const session = makeProgramSession();
    const saved = {
      ...session, title: 'Changed after the client read', cycle: 'Winter', cycleId: 'cycle-2',
      date: '2027-01-12', startTime: '13:00', endTime: '15:00',
    };
    const { result, invalidate, calendar, onSessionSynced } = renderActions();
    api.setSession.mockResolvedValue(saved);

    await act(async () => { await result.current.move(session, '2027-01-12'); });

    expect(api.setSession).toHaveBeenCalledExactlyOnceWith({ date: '2027-01-12' }, session.id);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(calendar.upsert).toHaveBeenCalledWith(saved);
    expect(onSessionSynced).toHaveBeenCalledWith(saved);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['programs', 'cycle-assignments'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['sessions', saved.id, 'roster'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['hours'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['hours-sessions'] });
    expect(result.current.calendarRevision).toBe(0);
  });

  it('retains the table positions when a calendar move stays in the same cycle', async () => {
    const session = makeProgramSession();
    const saved = { ...session, date: '2026-08-11' };
    const { result, invalidate } = renderActions();
    api.setSession.mockResolvedValue(saved);

    await act(async () => { await result.current.move(session, saved.date); });

    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
  });

  it('keeps failed moves unchanged and records the move error', async () => {
    const { result, calendar, onSessionSynced, invalidate } = renderActions();
    api.setSession.mockRejectedValueOnce(new Error('Session has already started'));

    await act(async () => { expect(await result.current.move(makeProgramSession(), '2027-01-12')).toBeNull(); });

    expect(result.current.actionError).toBe('Session has already started');
    expect(calendar.upsert).not.toHaveBeenCalled();
    expect(onSessionSynced).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('removes deleted rows without rebuilding the calendar buffer', async () => {
    const session = makeProgramSession();
    const { result, invalidate, calendar, onSessionRemoved } = renderActions();
    api.deleteSession.mockResolvedValue({ id: session.id });

    act(() => result.current.delete(session));
    await act(() => (openModal.mock.lastCall?.[1] as ConfirmAction).onConfirm());

    expect(calendar.remove).toHaveBeenCalledWith(session.id);
    expect(onSessionRemoved).toHaveBeenCalledWith(session.id);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['programs', 'cycle-assignments'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['youth', 'attendance'] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(result.current.calendarRevision).toBe(0);
  });

  it('saves attendance records, updates the roster cache, for the opened session', async () => {
    const { result, client, invalidate } = renderActions();
    const session = makeProgramSession({ title: 'Saved attendance session' });
    const roster = [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Lee', status: 'present' as const, notes: null }];
    api.setSessionAttendance.mockResolvedValue({ session, roster });

    act(() => result.current.openAttendance(session, roster));
    const editor = openModal.mock.lastCall?.[1] as SessionAttendanceModalProps;
    expect(editor).toMatchObject({ session, roster });

    await act(async () => {
      await editor.onSave([{ youthId: 'youth-1', status: 'present', notes: null }]);
    });

    expect(api.setSessionAttendance).toHaveBeenCalledWith(session.id, [{ youthId: 'youth-1', status: 'present', notes: null }]);
    expect(client.getQueryData(['sessions', session.id, 'roster'])).toBe(roster);
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['youth', 'table'] });
    expect(result.current.calendarRevision).toBe(0);
  });

  it('saves created and edited sessions through the page action owner', async () => {
    const session = makeProgramSession();
    const { result, invalidate, calendar, onSessionSynced } = renderActions();
    api.setSession.mockResolvedValue(session);

    act(() => result.current.add({ programId: 'program-1' }));
    const addEditor = openModal.mock.lastCall?.[1] as SessionModalProps;
    expect(addEditor.target).toEqual({ mode: 'add', context: { programId: 'program-1' } });
    await act(async () => {
      await addEditor.onSave({ programId: 'program-1', sessionType: 'Regular', title: 'Workshop' });
    });
    expect(api.setSession).toHaveBeenLastCalledWith({ programId: 'program-1', sessionType: 'Regular', title: 'Workshop' }, undefined);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(result.current.calendarRevision).toBe(1);

    invalidate.mockClear();
    act(() => result.current.edit(session));
    const editEditor = openModal.mock.lastCall?.[1] as SessionModalProps;
    expect(editEditor.target).toEqual({ mode: 'edit', session });
    await act(async () => {
      await editEditor.onSave({ title: 'Updated' }, session.id);
    });
    expect(api.setSession).toHaveBeenLastCalledWith({ title: 'Updated' }, session.id);
    expect(calendar.upsert).toHaveBeenCalledWith(session);
    expect(onSessionSynced).toHaveBeenCalledWith(session);
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(result.current.calendarRevision).toBe(1);
  });

  it('preserves selection and calendar state when deletion fails', async () => {
    const { result, onSessionRemoved, calendar, invalidate } = renderActions();
    api.deleteSession.mockRejectedValueOnce(new Error('Delete failed'));

    act(() => result.current.delete(makeProgramSession()));
    await act(async () => { await expect((openModal.mock.lastCall?.[1] as ConfirmAction).onConfirm()).rejects.toThrow('Delete failed'); });

    expect(onSessionRemoved).not.toHaveBeenCalled();
    expect(calendar.remove).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });
});

/**
 * Mounts session actions with an isolated query cache and calendar callbacks.
 * @example renderActions() // actions and their selected-context callbacks
 */
function renderActions() {
  const client = createTestQueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries').mockResolvedValue();
  const onSessionSynced = vi.fn<Parameters<typeof useSessionActions>[0]['onSessionSynced']>();
  const onSessionRemoved = vi.fn<Parameters<typeof useSessionActions>[0]['onSessionRemoved']>();
  const hook = renderHook(() => useSessionActions({
    sessionQueryKey: ['sessions'],
    sessionTableQueryKey: ['sessions', 'table'],
    onSessionRemoved,
    onSessionSynced,
  }), {
    wrapper: createQueryClientWrapper(client),
  });
  const calendar = { upsert: vi.fn(), remove: vi.fn() };
  hook.result.current.calendarCacheRef.current = calendar;
  return { ...hook, client, invalidate, onSessionSynced, onSessionRemoved, calendar };
}
