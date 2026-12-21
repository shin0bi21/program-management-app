import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setProgram, setProgramCycles } from '../../api/programs.api';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';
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

  it('updates the selected program and refreshes its affected references', async () => {
    const client = createTestQueryClient();
    const tableKey = ['programs', 'table'];
    const derivedKeys = [['programs', 'cycle-assignments'], referenceDataKeys.programs(), referenceDataKeys.programs('assigned'), referenceDataKeys.sessionScheduling];
    derivedKeys.forEach(key => client.setQueryData(key, []));
    const onProgramSynced = vi.fn<Parameters<typeof useProgramsActions>[0]['onProgramSynced']>();
    const saved = { ...program, title: 'Zulu' };
    vi.mocked(setProgram).mockResolvedValue({ program: saved, updatedProgramCycles: [], removedProgramCycles: [], updatedYouth: [] });
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: tableKey, onProgramSynced,
    }), { wrapper: createQueryClientWrapper(client) });

    await act(() => result.current.saveProgram(programInput, program));

    expect(setProgram).toHaveBeenCalledWith(programInput, program.id);
    expect(onProgramSynced).toHaveBeenCalledWith(saved);
    derivedKeys.forEach(key => expect(client.getQueryState(key)?.isInvalidated).toBe(true));
  });

  it('invalidates only program table and derived queries after creation', async () => {
    const client = createTestQueryClient();
    const tableKey = ['programs', 'table'];
    const rows = { pages: [{ rows: [], nextCursor: null }], pageParams: [null] };
    client.setQueryData(tableKey, rows);
    client.setQueryData(['programs', 'unrelated'], []);
    const onProgramSynced = vi.fn<Parameters<typeof useProgramsActions>[0]['onProgramSynced']>();
    vi.mocked(setProgram).mockResolvedValue({ program, updatedProgramCycles: [], removedProgramCycles: [], updatedYouth: [] });
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: tableKey, onProgramSynced,
    }), { wrapper: createQueryClientWrapper(client) });

    await act(() => result.current.saveProgram(programInput));

    expect(setProgram).toHaveBeenCalledWith(programInput, undefined);
    expect(client.getQueryData(tableKey)).toBe(rows);
    expect(client.getQueryState(tableKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(['programs', 'unrelated'])?.isInvalidated).toBe(false);
    expect(onProgramSynced).not.toHaveBeenCalled();
  });

  it('replaces assigned cycles for the open program and invalidates assignments', async () => {
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    vi.mocked(setProgramCycles).mockResolvedValue({ updatedProgramCycles: [], removedProgramCycles: [], updatedYouth: [] });
    const { result } = renderHook(() => useProgramsActions({
      programTableQueryKey: ['programs', 'table'], onProgramSynced: vi.fn(),
    }), { wrapper: createQueryClientWrapper(client) });

    await act(() => result.current.saveProgramCycles(program, ['cycle-2']));

    expect(setProgramCycles).toHaveBeenCalledWith(program.id, ['cycle-2']);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['programs', 'cycle-assignments'] });
  });
});
