import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteProgramCycle, setProgramCycle } from '../../api/cycles.api';
import { setProgram, setProgramCycles } from '../../api/programs.api';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import type { Program } from '../../types';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import useProgramsActions from './useProgramsActions';

vi.mock('../../api/cycles.api', () => ({
  deleteProgramCycle: vi.fn(),
  setProgramCycle: vi.fn(),
}));
vi.mock('../../api/programs.api', () => ({
  setProgram: vi.fn(),
  setProgramCycles: vi.fn(),
}));

const program: Program = {
  id: 'program-1',
  title: 'Alpha',
  enrollmentRequired: true,
  minAge: 12,
  maxAge: 15,
  defaultDayOfWeek: 'tuesday',
  defaultStartTime: '17:00',
  defaultEndTime: '19:30',
  timezone: 'America/Toronto',
};

const cycle = {
  id: 'cycle-1',
  title: 'Fall 2026',
  startsOn: '2026-09-01',
  endsOn: '2027-01-31',
  state: 'upcoming' as const,
};

describe('useProgramsActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('distinguishes closed, create, and edit targets for program and cycle modals', () => {
    const client = createTestQueryClient();
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: ['programs', 'table'], onProgramSynced: vi.fn(),
    }), { wrapper: createQueryClientWrapper(client) });

    expect(result.current.programModal.target).toBeNull();
    act(() => result.current.addProgram());
    expect(result.current.programModal.target).toEqual({ mode: 'add' });
    act(() => result.current.editProgram(program));
    expect(result.current.programModal.target).toEqual({ mode: 'edit', program });
    act(() => result.current.programModal.close());
    expect(result.current.programModal.target).toBeNull();

    act(() => result.current.addCycle());
    expect(result.current.cycleModal.target).toEqual({ mode: 'add' });
    act(() => result.current.cycleModal.close());
    expect(result.current.cycleModal.target).toBeNull();
  });

  it('updates the selected program and refreshes its affected references', async () => {
    const client = createTestQueryClient();
    const tableKey = ['programs', 'table'];
    const derivedKeys = [['programs', 'cycle-assignments'], referenceDataKeys.programs(false), referenceDataKeys.programs(true), referenceDataKeys.sessionScheduling];
    derivedKeys.forEach(key => client.setQueryData(key, []));
    const onProgramSynced = vi.fn();
    const saved = { ...program, title: 'Zulu' };
    vi.mocked(setProgram).mockResolvedValue({ program: saved, updatedProgramCycles: [], removedProgramCycles: [] });
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: tableKey, onProgramSynced,
    }), { wrapper: createQueryClientWrapper(client) });

    act(() => result.current.editProgram(program));
    await act(() => result.current.programModal.save({ title: 'Zulu' }));

    expect(setProgram).toHaveBeenCalledWith({ title: 'Zulu' }, program.id);
    expect(onProgramSynced).toHaveBeenCalledWith(saved);
    derivedKeys.forEach(key => expect(client.getQueryState(key)?.isInvalidated).toBe(true));
  });

  it('invalidates only program table and derived queries after creation', async () => {
    const client = createTestQueryClient();
    const tableKey = ['programs', 'table'];
    const rows = { pages: [{ rows: [], nextCursor: null }], pageParams: [null] };
    client.setQueryData(tableKey, rows);
    client.setQueryData(['programs', 'unrelated'], []);
    const onProgramSynced = vi.fn();
    vi.mocked(setProgram).mockResolvedValue({ program, updatedProgramCycles: [], removedProgramCycles: [] });
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: tableKey, onProgramSynced,
    }), { wrapper: createQueryClientWrapper(client) });

    act(() => result.current.addProgram());
    await act(() => result.current.programModal.save({ title: 'New program' }));

    expect(setProgram).toHaveBeenCalledWith({ title: 'New program' });
    expect(client.getQueryData(tableKey)).toBe(rows);
    expect(client.getQueryState(tableKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(['programs', 'unrelated'])?.isInvalidated).toBe(false);
    expect(onProgramSynced).not.toHaveBeenCalled();
  });

  it('replaces assigned cycles for the open program and invalidates assignments', async () => {
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    vi.mocked(setProgramCycles).mockResolvedValue({ updatedProgramCycles: [], removedProgramCycles: [] });
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: ['programs', 'table'], onProgramSynced: vi.fn(),
    }), { wrapper: createQueryClientWrapper(client) });

    act(() => result.current.manageProgramCycles(program));
    await act(() => result.current.assignmentsModal.save(['cycle-2']));

    expect(setProgramCycles).toHaveBeenCalledWith(program.id, ['cycle-2']);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['programs', 'cycle-assignments'] });
  });

  it('updates cycle choices from the saved response', async () => {
    const client = createTestQueryClient();
    const saved = { ...cycle, title: 'Updated cycle' };
    vi.mocked(setProgramCycle).mockResolvedValue({ cycle: saved, updatedProgramCycles: [], removedProgramCycles: [] });
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: ['programs', 'table'], onProgramSynced: vi.fn(),
    }), { wrapper: createQueryClientWrapper(client) });
    client.setQueryData(referenceDataKeys.cycles, [cycle]);

    act(() => result.current.editCycle(cycle));
    await act(() => result.current.cycleModal.save({ title: 'Updated cycle', programIds: [] }));

    expect(setProgramCycle).toHaveBeenCalledWith({ title: 'Updated cycle', programIds: [] }, cycle.id);
    expect(client.getQueryData(referenceDataKeys.cycles)).toEqual([saved]);
  });

  it('deletes the requested cycle and removes it from cached choices', async () => {
    vi.mocked(deleteProgramCycle).mockResolvedValue({ id: cycle.id });
    const client = createTestQueryClient();
    const otherCycle = { ...cycle, id: 'cycle-2' };
    client.setQueryData(referenceDataKeys.cycles, [cycle, otherCycle]);
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: ['programs', 'table'], onProgramSynced: vi.fn(),
    }), { wrapper: createQueryClientWrapper(client) });

    act(() => result.current.deleteCycle(cycle));
    await act(async () => result.current.confirmation.action?.onConfirm());

    expect(deleteProgramCycle).toHaveBeenCalledWith(cycle.id);
    expect(client.getQueryData(referenceDataKeys.cycles)).toEqual([otherCycle]);
  });

  it('does not reconcile when deletion fails', async () => {
    vi.mocked(deleteProgramCycle).mockRejectedValue(new Error('Cycle is in use'));
    const client = createTestQueryClient();
    client.setQueryData(referenceDataKeys.cycles, [cycle]);
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: ['programs', 'table'], onProgramSynced: vi.fn(),
    }), { wrapper: createQueryClientWrapper(client) });

    act(() => result.current.deleteCycle(cycle));
    await expect(result.current.confirmation.action?.onConfirm()).rejects.toThrow('Cycle is in use');
    expect(client.getQueryData(referenceDataKeys.cycles)).toEqual([cycle]);
  });
});
