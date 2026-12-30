import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeHoursItem } from '../../../../../../tests/factories/hours';
import useHoursModal from './useHoursModal';
import { getDate } from '../../../../../../common/utils/date';

const staffId = '00000000-0000-4000-8000-000000000001';

describe('useHoursModal', () => {
  it('defaults the work date to today when no date is supplied', () => {
    const date = getDate();
    const { result } = renderHook(() => useHoursModal({ context: { staffId } }));

    expect(result.current.draft.date).toBe(date);
  });

  it('shows the shared validation error on the program field', async () => {
    const onSave = vi.fn<Parameters<ReturnType<typeof useHoursModal>['handleSubmit']>[0]>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useHoursModal({ context: { staffId } }));

    await act(() => result.current.handleSubmit(onSave)());
    expect(result.current.errors.programId?.message).toBe('Select a program');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('clears the saved category when editing an entry and switching programs', () => {
    const entry = makeHoursItem({ category: 'meeting' });
    const { result } = renderHook(() => useHoursModal({ entry }));
    act(() => result.current.selectProgramId('00000000-0000-4000-8000-000000000003'));
    expect(result.current.draft.category).toBeUndefined();
  });

  it('clears the selected category when switching to a different program', () => {
    const { result } = renderHook(() => useHoursModal({ context: { staffId } }));

    act(() => {
      result.current.selectProgramId('00000000-0000-4000-8000-000000000002');
      result.current.selectCategory('session');
    });
    expect(result.current.draft.category).toBe('session');

    act(() => {
      result.current.selectProgramId('00000000-0000-4000-8000-000000000003');
    });
    expect(result.current.draft.category).toBeUndefined();
  });
});
