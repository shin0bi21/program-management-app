import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setProgram, setProgramCycles } from '../../api/programs.api';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { readTable, seedTableRows } from '../../../../../tests/tableTestUtils';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import useProgramsActions from './useProgramsActions';

vi.mock('../../api/programs.api', () => ({
  setProgram: vi.fn(),
  setProgramCycles: vi.fn(),
}));

const program: Program = {
  id: 'program-1',
  title: 'Alpha',
  description: null,
  enrollmentRequired: true,
  minAge: 12,
  maxAge: 15,
  defaultDayOfWeek: 'tuesday',
  defaultStartTime: '17:00',
  defaultEndTime: '19:30',
  categoryIds: ['session', 'planning_prep'],
  type: 'youth',
};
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

    await act(() => result.current.saveProgram(programInput));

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

    await act(() => result.current.saveProgram(programInput, program));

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

    await act(() => result.current.saveProgramCycles(program, ['cycle-2']));

    expect(setProgramCycles).toHaveBeenCalledWith(program.id, ['cycle-2']);
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['programs', 'cycle-assignments'], ['programs', 'enrollments'],
      ['programs', 'overview'], ['programs', 'cycle-attendance'],
    ]);
  });
});
