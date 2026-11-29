import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeProgramSession } from '../../../../../tests/factories/session';
import type { Session } from '../../../../../common/features/programming/sessions/types';
import useSessionActions from './useSessionActions';

const api = vi.hoisted(() => ({ deleteSession: vi.fn(), setSession: vi.fn(), setSessionAttendance: vi.fn() }));
vi.mock('../../api/sessions.api', () => ({
  deleteSession: api.deleteSession,
  setSession: api.setSession,
  setSessionAttendance: api.setSessionAttendance,
}));

/**
 * Mounts session actions with an isolated query cache and calendar callbacks.
 * @example renderActions() // actions and their selected-context callbacks
 */
function renderActions() {
  const client = createTestQueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries').mockResolvedValue();
  const onSessionSynced = vi.fn();
  const onSessionRemoved = vi.fn();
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

describe('useSessionActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reconciles a move into another cycle and locks duplicate drops or edits', async () => {
    const session = makeProgramSession();
    const saved = makeProgramSession({
      ...session, title: 'Changed after the client read', cycle: 'Winter', cycleId: 'cycle-2',
      date: '2027-01-12', startTime: '13:00', endTime: '15:00',
    });
    const { result, invalidate, calendar, onSessionSynced } = renderActions();
    let finish!: (value: Session) => void;
    api.setSession.mockReturnValue(new Promise<Session>(resolve => { finish = resolve; }));

    let first!: ReturnType<typeof result.current.move>;
    await act(async () => {
      first = result.current.move(session, '2027-01-12');
      await result.current.move(session, '2027-01-13');
      result.current.edit(session);
    });
    expect(api.setSession).toHaveBeenCalledExactlyOnceWith({ id: session.id, date: '2027-01-12' });
    expect(result.current.isSessionPending(session.id)).toBe(true);
    expect(result.current.sessionModal.target).toBeNull();

    await act(async () => { finish(saved); await first; });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(calendar.upsert).toHaveBeenCalledWith(saved);
    expect(onSessionSynced).toHaveBeenCalledWith(saved);
    expect(result.current.isSessionPending(session.id)).toBe(false);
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

  it('keeps failed moves unchanged and permits a retry', async () => {
    const { result, calendar, onSessionSynced, invalidate } = renderActions();
    api.setSession.mockRejectedValueOnce(new Error('Session has already started'));

    await act(async () => { expect(await result.current.move(makeProgramSession(), '2027-01-12')).toBeNull(); });

    expect(result.current.moveError).toBe('Session has already started');
    expect(result.current.isSessionPending('session-1')).toBe(false);
    expect(calendar.upsert).not.toHaveBeenCalled();
    expect(onSessionSynced).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('removes deleted rows without rebuilding the calendar buffer', async () => {
    const session = makeProgramSession();
    const { result, invalidate, calendar, onSessionRemoved } = renderActions();
    api.deleteSession.mockResolvedValue({ id: session.id });

    act(() => result.current.delete(session));
    await act(() => result.current.confirmation.action!.onConfirm());

    expect(calendar.remove).toHaveBeenCalledWith(session.id);
    expect(onSessionRemoved).toHaveBeenCalledWith(session.id);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['programs', 'cycle-assignments'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['youth', 'attendance'] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(result.current.calendarRevision).toBe(0);
  });

  it('saves attendance records, updates the roster cache, and manages the attendance modal target', async () => {
    const { result, client, invalidate } = renderActions();
    const session = makeProgramSession({ title: 'Saved attendance session' });
    const roster = [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Lee', status: 'present' as const, notes: null }];
    api.setSessionAttendance.mockResolvedValue({ session, roster });

    act(() => result.current.attendanceModal.open(session, roster));
    expect(result.current.attendanceModal.target).toEqual({ session, roster });

    await act(async () => {
      await result.current.attendanceModal.save([{ youthId: 'youth-1', status: 'present', notes: null }]);
    });

    expect(api.setSessionAttendance).toHaveBeenCalledWith(session.id, [{ youthId: 'youth-1', status: 'present', notes: null }]);
    expect(client.getQueryData(['sessions', session.id, 'roster'])).toBe(roster);
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['youth', 'table'] });
    expect(result.current.calendarRevision).toBe(0);

    act(() => result.current.attendanceModal.close());
    expect(result.current.attendanceModal.target).toBeNull();
  });

  it('saves created and edited sessions through the page action owner', async () => {
    const session = makeProgramSession();
    const { result, invalidate, calendar, onSessionSynced } = renderActions();
    api.setSession.mockResolvedValue(session);

    act(() => result.current.add({ programId: 'program-1' }));
    expect(result.current.sessionModal.target).toEqual({ mode: 'add', context: { programId: 'program-1' } });
    await act(async () => {
      await result.current.sessionModal.save({ programId: 'program-1', sessionType: 'Regular', title: 'Workshop' });
    });
    expect(api.setSession).toHaveBeenLastCalledWith({ programId: 'program-1', sessionType: 'Regular', title: 'Workshop' });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(result.current.calendarRevision).toBe(1);

    invalidate.mockClear();
    act(() => result.current.edit(session));
    expect(result.current.sessionModal.target).toEqual({ mode: 'edit', session });
    await act(async () => {
      await result.current.sessionModal.save({ id: session.id, title: 'Updated' });
    });
    expect(api.setSession).toHaveBeenLastCalledWith({ id: session.id, title: 'Updated' });
    expect(calendar.upsert).toHaveBeenCalledWith(session);
    expect(onSessionSynced).toHaveBeenCalledWith(session);
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(result.current.calendarRevision).toBe(1);

    act(() => result.current.sessionModal.close());
    expect(result.current.sessionModal.target).toBeNull();
  });

  it('preserves selection and calendar state when deletion fails', async () => {
    const { result, onSessionRemoved, calendar, invalidate } = renderActions();
    api.deleteSession.mockRejectedValueOnce(new Error('Delete failed'));

    act(() => result.current.delete(makeProgramSession()));
    await act(async () => { await expect(result.current.confirmation.action!.onConfirm()).rejects.toThrow('Delete failed'); });

    expect(onSessionRemoved).not.toHaveBeenCalled();
    expect(calendar.remove).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });
});
