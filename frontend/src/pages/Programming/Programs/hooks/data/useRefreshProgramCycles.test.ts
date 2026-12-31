import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import useRefreshProgramCycles from './useRefreshProgramCycles';

it('reloads cycles, enrollments, the overview and the attendance report, but not the program rows', async () => {
  const client = createTestQueryClient();
  const reloaded = [
    ['programs', 'cycle-assignments'],
    ['programs', 'enrollments', 'program-1', 'cycle-1'],
    ['programs', 'overview', 'program-1'],
    ['programs', 'cycle-attendance', 'program-1', 'cycle-1'],
  ];
  const kept = ['programs', 'table'];
  [...reloaded, kept].forEach(queryKey => client.setQueryData(queryKey, []));
  const { result } = renderHook(() => useRefreshProgramCycles(), { wrapper: createQueryClientWrapper(client) });

  await act(() => result.current());

  expect(reloaded.map(queryKey => client.getQueryState(queryKey)?.isInvalidated)).toEqual([true, true, true, true]);
  expect(client.getQueryState(kept)?.isInvalidated).toBe(false);
});
