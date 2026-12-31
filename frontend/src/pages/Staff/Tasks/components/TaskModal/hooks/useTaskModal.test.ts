import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../../tests/factories/task';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import useTaskModal from './useTaskModal';
import { getDate } from '../../../../../../common/utils/date';

const staffId = '00000000-0000-4000-8000-000000000001';
const programId = '00000000-0000-4000-8000-000000000002';

describe('useTaskModal', () => {
  it.each([undefined, '2026-08-10'])('defaults missing dates from the supplied start date %s or today', startDate => {
    const date = startDate ?? getDate();
    const { result } = renderHook(() => useTaskModal({
      context: { startDate },
    }), { wrapper: wrapper() });

    expect(result.current.draft).toMatchObject({ startDate: date, dueDate: date });
  });

  it('initializes an edit and saves it with the chosen selectors', async () => {
    const task = makeTask({ title: 'Prepare workshop', details: 'Draft materials' });
    const onSave = vi.fn<Parameters<ReturnType<typeof useTaskModal>['handleSubmit']>[0]>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useTaskModal({ task }), { wrapper: wrapper() });

    await act(() => result.current.selectStaffId(staffId));
    await act(() => result.current.selectProgramId(programId));
    await act(() => result.current.selectCategory('outreach'));
    await act(() => result.current.handleSubmit(onSave)());

    expect(onSave).toHaveBeenCalledOnce();
    expect(onSave.mock.lastCall?.[0]).toEqual({
      title: 'Prepare workshop',
      details: 'Draft materials',
      category: 'outreach',
      programId,
      startDate: task.startDate,
      dueDate: task.dueDate,
      staffId,
    });
  });

  it('clears category only when selecting a different program', () => {
    const otherProgramId = '00000000-0000-4000-8000-000000000003';
    const task = makeTask({ programId, category: 'outreach' });
    const { result } = renderHook(() => useTaskModal({ task }), { wrapper: wrapper() });

    act(() => result.current.selectProgramId(programId));
    expect(result.current.draft.category).toBe('outreach');

    act(() => result.current.selectProgramId(otherProgramId));
    expect(result.current.draft.programId).toBe(otherProgramId);
    expect(result.current.draft.category).toBeUndefined();
  });
});

function wrapper() {
  return createQueryClientWrapper(createTestQueryClient());
}
