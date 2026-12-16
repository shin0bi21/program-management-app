import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../../tests/factories/task';
import useTaskModal from './useTaskModal';
import { getDate } from '../../../../../../common/utils/date';

describe('useTaskModal', () => {
  it.each([undefined, '2026-08-10'])('defaults missing dates from the supplied start date %s or today', startDate => {
    const date = startDate ?? getDate();
    const { result } = renderHook(() => useTaskModal({
      target: { mode: 'add', context: { startDate } }, onSave: vi.fn().mockResolvedValue(undefined),
    }));

    expect(result.current.draft).toMatchObject({ startDate: date, dueDate: date });
  });

  it('initializes an edit and saves trimmed fields with the chosen selectors', async () => {
    const task = makeTask({ title: '  Prepare workshop  ', details: '  Draft materials  ' });
    const onSave = vi.fn<Parameters<typeof useTaskModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useTaskModal({ target: { mode: 'edit', task }, onSave }));

    await act(() => result.current.selectStaffId('staff-2'));
    await act(() => result.current.selectProgramId('program-2'));
    await act(() => result.current.selectCategory('outreach'));
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      title: 'Prepare workshop',
      details: 'Draft materials',
      category: 'outreach',
      programId: 'program-2',
      startDate: task.startDate,
      dueDate: task.dueDate,
      staffId: 'staff-2',
    });
  });

  it('moves the due date with a newly selected start date', () => {
    const { result } = renderHook(() => useTaskModal({
      target: { mode: 'add', context: { startDate: '2026-08-10', dueDate: '2026-08-14', staffId: 'staff-1' } },
      onSave: vi.fn().mockResolvedValue(undefined),
    }));

    act(() => result.current.selectStartDate('2026-09-20'));

    expect(result.current.draft).toMatchObject({ startDate: '2026-09-20', dueDate: '2026-09-20' });
  });
});
