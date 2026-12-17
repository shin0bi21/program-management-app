import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../../tests/factories/task';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import useTaskModal from './useTaskModal';
import { getDate } from '../../../../../../common/utils/date';

const wrapper = () => createQueryClientWrapper(createTestQueryClient());
const staffId = '00000000-0000-4000-8000-000000000001';
const programId = '00000000-0000-4000-8000-000000000002';

describe('useTaskModal', () => {
  it.each([undefined, '2026-08-10'])('defaults missing dates from the supplied start date %s or today', startDate => {
    const date = startDate ?? getDate();
    const { result } = renderHook(() => useTaskModal({
      target: { mode: 'add', context: { startDate } }, onSave: vi.fn().mockResolvedValue(undefined),
    }), { wrapper: wrapper() });

    expect(result.current.draft).toMatchObject({ startDate: date, dueDate: date });
  });

  it('initializes an edit and saves it with the chosen selectors', async () => {
    const task = makeTask({ title: 'Prepare workshop', details: 'Draft materials' });
    const onSave = vi.fn<Parameters<typeof useTaskModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useTaskModal({ target: { mode: 'edit', task }, onSave }), { wrapper: wrapper() });

    await act(() => result.current.selectStaffId(staffId));
    await act(() => result.current.selectProgramId(programId));
    await act(() => result.current.selectCategory('outreach'));
    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      title: 'Prepare workshop',
      details: 'Draft materials',
      category: 'outreach',
      programId,
      startDate: task.startDate,
      dueDate: task.dueDate,
      staffId,
    }));
  });

  it('moves the due date with a newly selected start date', () => {
    const { result } = renderHook(() => useTaskModal({
      target: { mode: 'add', context: { startDate: '2026-08-10', dueDate: '2026-08-14', staffId: 'staff-1' } },
      onSave: vi.fn().mockResolvedValue(undefined),
    }), { wrapper: wrapper() });

    act(() => result.current.selectStartDate('2026-09-20'));

    expect(result.current.draft).toMatchObject({ startDate: '2026-09-20', dueDate: '2026-09-20' });
  });
});
