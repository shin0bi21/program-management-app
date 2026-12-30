import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { SetHoursInput } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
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

  it('starts from the saved entry and submits every field', async () => {
    const entry = makeHoursItem({ staffId, programId: '00000000-0000-4000-8000-000000000002' });
    const onSave = vi.fn<(input: SetHoursInput) => void>();
    const { result } = renderHook(() => useHoursModal({ entry }));

    await act(() => result.current.register('date').onChange({ target: { name: 'date', value: '2026-08-20' }, type: 'change' }));
    await act(() => result.current.selectCategory('session'));
    await act(() => result.current.handleSubmit(input => onSave(input))());

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      staffId,
      programId: entry.programId,
      category: 'session',
      date: '2026-08-20',
      hours: entry.hours,
      note: entry.note,
    });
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
