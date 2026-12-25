import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeYouthProfile } from '../../../../tests/factories/youth';
import { makeProgramSession } from '../../../../tests/factories/session';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import { setYouth, setYouthContacts } from '../../api/youth.api';
import { setAttendance } from '../../components/YouthAttendanceModal/api/youthAttendance.api';
import type { UseYouthModalOptions } from '../../components/YouthModal/hooks/useYouthModal';
import { useYouthActions } from './useYouthActions';

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

vi.mock('../../api/youth.api', () => ({ setYouth: vi.fn(), setYouthContacts: vi.fn() }));
vi.mock('../../components/YouthAttendanceModal/api/youthAttendance.api', () => ({ setAttendance: vi.fn() }));

const input = { firstName: 'Maya', lastName: 'Lee', dateOfBirth: null, addresses: [], contacts: [] };

describe('useYouthActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a profile and refreshes the table without changing the selection', async () => {
    vi.mocked(setYouth).mockResolvedValue(makeYouthProfile());
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.queryClient, 'invalidateQueries').mockResolvedValue();

    act(() => rendered.result.current.addYouth());
    const modal = openModal.mock.lastCall?.[1] as Extract<UseYouthModalOptions, { mode?: 'full' }>;
    await act(() => modal.onSave(input));

    expect(setYouth).toHaveBeenCalledWith(input, undefined);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['youth', 'table'] });
    expect(rendered.onYouthSynced).not.toHaveBeenCalled();
  });

  it('saves the edited profile and its contacts and updates the selected context', async () => {
    const youth = makeYouthProfile();
    const saved = makeYouthProfile({ firstName: 'Updated' });
    vi.mocked(setYouth).mockResolvedValue(saved);
    vi.mocked(setYouthContacts).mockResolvedValue(saved);
    const contacts = [{ phoneNumber: '4165550100', type: 'parent' as const }];
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.queryClient, 'invalidateQueries').mockResolvedValue();

    act(() => rendered.result.current.editYouth(youth));
    const modal = openModal.mock.lastCall?.[1] as Extract<UseYouthModalOptions, { mode?: 'full' }>;
    await act(() => modal.onSave(input));
    act(() => rendered.result.current.editContact(youth));
    const contactsModal = openModal.mock.lastCall?.[1] as Extract<UseYouthModalOptions, { mode: 'contact' }>;
    await act(() => contactsModal.onSave(contacts));

    expect(setYouth).toHaveBeenCalledWith(input, youth.id);
    expect(setYouthContacts).toHaveBeenCalledWith(youth.id, contacts);
    expect(rendered.onYouthSynced).toHaveBeenCalledTimes(2);
    expect(rendered.onYouthSynced).toHaveBeenCalledWith(saved);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('saves attendance and refreshes affected session rosters and summaries', async () => {
    const youth = makeYouthProfile();
    const session = makeProgramSession();
    vi.mocked(setAttendance).mockResolvedValue({ attendance: { groups: [] }, updatedYouth: youth, updatedSessions: [session] });
    const programCycle = { programId: 'program-1', cycleId: 'cycle-1' };
    const records = [{ sessionId: session.id, status: 'present' as const, notes: null }];
    const rendered = renderActions();
    const invalidate = vi.spyOn(rendered.queryClient, 'invalidateQueries').mockResolvedValue();

    await act(() => rendered.result.current.saveAttendance(youth.id, programCycle, records));

    expect(setAttendance).toHaveBeenCalledWith(youth.id, programCycle, records);
    expect(rendered.onYouthSynced).toHaveBeenCalledWith(youth);
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['youth', 'table'] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['sessions', 'table'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['sessions', session.id, 'roster'] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['programs', 'cycle-assignments'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['youth', 'attendance', youth.id] });
  });
});

/**
 * Mounts Youth actions with isolated queries and a selected-profile callback.
 * @example renderActions() // actions and query client for one test
 */
function renderActions() {
  const queryClient = createTestQueryClient();
  const onYouthSynced = vi.fn();
  const rendered = renderHook(() => useYouthActions({
    youthQueryKey: ['youth'],
    youthTableQueryKey: ['youth', 'table'],
    onYouthSynced,
  }), {
    wrapper: createQueryClientWrapper(queryClient),
  });
  return { ...rendered, queryClient, onYouthSynced };
}
