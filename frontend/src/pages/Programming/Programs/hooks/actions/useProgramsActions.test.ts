import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setProgram, setProgramCycles } from '../../api/programs.api';
import { makeProgram } from '../../../../../tests/factories/program';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { readTable, seedTableRows } from '../../../../../tests/tableTestUtils';
import ProgramCyclesModal, { type ProgramCyclesModalProps } from '../../components/ProgramCyclesModal/ProgramCyclesModal';
import ProgramModal, { type ProgramModalProps } from '../../components/ProgramModal/ProgramModal';
import useProgramsActions from './useProgramsActions';

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

vi.mock('../../api/programs.api', () => ({
  setProgram: vi.fn(),
  setProgramCycles: vi.fn(),
}));

const program = makeProgram({ title: 'Alpha' });
const programInput = {
  title: 'Alpha', description: null, enrollmentRequired: true,
  defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null, categoryIds: ['session' as const, 'planning_prep' as const],
};

describe('useProgramsActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reloads only the program table after creation', async () => {
    const client = createTestQueryClient();
    const tableKey = ['programs', 'table'];
    seedTableRows(client, tableKey, []);
    client.setQueryData(['programs', 'unrelated'], []);
    const onProgramSynced = vi.fn<Parameters<typeof useProgramsActions>[0]['onProgramSynced']>();
    vi.mocked(setProgram).mockResolvedValue(program);
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: tableKey, onProgramSynced,
    }), { wrapper: createQueryClientWrapper(client) });

    act(() => result.current.addProgram());
    expect(openModal).toHaveBeenLastCalledWith(ProgramModal, expect.any(Object));
    await act(() => (openModal.mock.lastCall?.[1] as ProgramModalProps).onSave(programInput));

    expect(setProgram).toHaveBeenCalledWith(programInput, undefined);
    expect(readTable(client, tableKey)).toEqual({ rows: [], reloading: true });
    expect(client.getQueryState(['programs', 'unrelated'])?.isInvalidated).toBe(false);
    expect(onProgramSynced).not.toHaveBeenCalled();
  });

  it('updates the row and selected program after an edit', async () => {
    const client = createTestQueryClient();
    const tableKey = ['programs', 'table'];
    const onProgramSynced = vi.fn<Parameters<typeof useProgramsActions>[0]['onProgramSynced']>();
    const saved = { ...program, title: 'Zulu' };
    seedTableRows(client, tableKey, [program]);
    vi.mocked(setProgram).mockResolvedValue(saved);
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: tableKey, onProgramSynced,
    }), { wrapper: createQueryClientWrapper(client) });

    act(() => result.current.editProgram(program));
    expect(openModal).toHaveBeenLastCalledWith(ProgramModal, expect.objectContaining({ program }));
    await act(() => (openModal.mock.lastCall?.[1] as ProgramModalProps).onSave(programInput, program));

    expect(setProgram).toHaveBeenCalledWith(programInput, program.id);
    expect(onProgramSynced).toHaveBeenCalledWith(saved);
    expect(readTable(client, tableKey)).toEqual({ rows: [saved], reloading: false });
  });

  it('replaces assigned cycles for the open program and reloads its cycles, enrollments, overview and attendance', async () => {
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    vi.mocked(setProgramCycles).mockResolvedValue(undefined);
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: ['programs', 'table'], onProgramSynced: vi.fn(),
    }), { wrapper: createQueryClientWrapper(client) });

    act(() => result.current.manageProgramCycles(program));
    expect(openModal).toHaveBeenLastCalledWith(ProgramCyclesModal, expect.objectContaining({ program }));
    await act(() => (openModal.mock.lastCall?.[1] as ProgramCyclesModalProps).onSave(program, ['cycle-2']));

    expect(setProgramCycles).toHaveBeenCalledWith(program.id, ['cycle-2']);
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['programs', 'cycle-assignments'], ['programs', 'enrollments'],
      ['programs', 'overview'], ['programs', 'cycle-attendance'],
    ]);
  });
});
