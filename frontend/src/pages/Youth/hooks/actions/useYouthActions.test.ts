import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeYouthProfile } from '../../../../tests/factories/youth';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import { readTable, seedTableRows } from '../../../../tests/tableTestUtils';
import { setYouth, setYouthContacts } from '../../api/youth.api';
import { setAttendance } from '../../components/YouthAttendanceModal/api/youthAttendance.api';
import type { YouthModalProps } from '../../components/YouthModal/YouthModal';
import { useYouthActions } from './useYouthActions';

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

vi.mock('../../api/youth.api', () => ({ setYouth: vi.fn(), setYouthContacts: vi.fn() }));
vi.mock('../../components/YouthAttendanceModal/api/youthAttendance.api', () => ({ setAttendance: vi.fn() }));

const youth = makeYouthProfile();
const tableKey = ['youth', 'table'];
const input = { firstName: 'Maya', lastName: 'Lee', dateOfBirth: null, addresses: [], contacts: [] };

describe('useYouthActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a profile and refreshes the table without changing the selection', async () => {
    vi.mocked(setYouth).mockResolvedValue(makeYouthProfile());
    const rendered = renderActions();

    act(() => rendered.result.current.addYouth());
    const modal = openModal.mock.lastCall?.[1] as Extract<YouthModalProps, { mode?: 'full' }>;
    await act(() => modal.onSave(input));

    expect(setYouth).toHaveBeenCalledWith(input, undefined);
    expect(readTable(rendered.queryClient, tableKey).reloading).toBe(true);
    expect(rendered.onYouthSynced).not.toHaveBeenCalled();
  });

  it('updates the row and selected context after profile and contact edits', async () => {
    const saved = makeYouthProfile({ firstName: 'Updated' });
    const savedContacts = makeYouthProfile({
      firstName: 'Updated', contacts: [{ id: 'contact-1', phoneNumber: '4165550100', type: 'parent' }],
    });
    vi.mocked(setYouth).mockResolvedValue(saved);
    vi.mocked(setYouthContacts).mockResolvedValue(savedContacts);
    const contacts = [{ phoneNumber: '4165550100', type: 'parent' as const }];
    const rendered = renderActions();

    act(() => rendered.result.current.editYouth(youth));
    const modal = openModal.mock.lastCall?.[1] as Extract<YouthModalProps, { mode?: 'full' }>;
    await act(() => modal.onSave(input));
    expect(setYouth).toHaveBeenCalledWith(input, youth.id);
    expect(rendered.onYouthSynced).toHaveBeenLastCalledWith(saved);
    expect(readTable(rendered.queryClient, tableKey)).toEqual({ rows: [saved], reloading: false });

    act(() => rendered.result.current.editContact(youth));
    const contactsModal = openModal.mock.lastCall?.[1] as Extract<YouthModalProps, { mode: 'contact' }>;
    await act(() => contactsModal.onSave(contacts));
    expect(setYouthContacts).toHaveBeenCalledWith(youth.id, contacts);
    expect(rendered.onYouthSynced).toHaveBeenLastCalledWith(savedContacts);
    expect(readTable(rendered.queryClient, tableKey)).toEqual({ rows: [savedContacts], reloading: false });
  });

  it('saves attendance and reloads only that youth attendance', async () => {
    const attendanceKey = ['youth', 'attendance', youth.id];
    const otherAttendanceKey = ['youth', 'attendance', 'youth-2'];
    vi.mocked(setAttendance).mockResolvedValue(undefined);
    const programCycle = { programId: 'program-1', cycleId: 'cycle-1' };
    const records = [{ sessionId: 'session-1', status: 'present' as const, notes: null }];
    const rendered = renderActions();
    rendered.queryClient.setQueryData(attendanceKey, { groups: [] });
    rendered.queryClient.setQueryData(otherAttendanceKey, { groups: [] });

    await act(() => rendered.result.current.saveAttendance(youth.id, programCycle, records));

    expect(setAttendance).toHaveBeenCalledWith(youth.id, programCycle, records);
    expect(rendered.onYouthSynced).not.toHaveBeenCalled();
    expect(rendered.queryClient.getQueryState(attendanceKey)?.isInvalidated).toBe(true);
    expect(rendered.queryClient.getQueryState(otherAttendanceKey)?.isInvalidated).toBe(false);
    expect(readTable(rendered.queryClient, tableKey).reloading).toBe(false);
  });
});

/**
 * Mounts Youth actions with the profile already loaded in an isolated table cache, and a selected-profile callback.
 * @example renderActions() // actions and query client for one test
 */
function renderActions() {
  const queryClient = createTestQueryClient();
  seedTableRows(queryClient, tableKey, [youth]);
  const onYouthSynced = vi.fn();
  const rendered = renderHook(() => useYouthActions({
    youthQueryKey: ['youth'],
    youthTableQueryKey: tableKey,
    onYouthSynced,
  }), {
    wrapper: createQueryClientWrapper(queryClient),
  });
  return { ...rendered, queryClient, onYouthSynced };
}
