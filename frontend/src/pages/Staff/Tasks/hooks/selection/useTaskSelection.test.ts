import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { makeTask } from '../../../../../tests/factories/task';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import useTaskSelection from './useTaskSelection';

const staff = [
  makeStaffReference(),
  makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' }),
];
const task = makeTask({ staffId: 'staff-2' });

describe('useTaskSelection', () => {
  it('starts on the signed-in user, then follows the clicked task or staff member', () => {
    const { result } = renderSelection();
    expect(result.current.selectedStaff).toBe(staff[0]);

    act(() => result.current.selectRecord(task));
    expect(result.current.selectedRecord).toBe(task);
    expect(result.current.selectedStaff).toBe(staff[1]);

    act(() => result.current.selectStaff(staff[0]));
    expect(result.current.selectedRecord).toBeNull();
    expect(result.current.selectedStaff).toBe(staff[0]);
  });

  it('follows the selected task to a new staff member and stays there after a delete', () => {
    const { result } = renderSelection();
    act(() => result.current.selectRecord({ ...task, staffId: 'staff-1' }));

    act(() => result.current.updateSelectedRecord(task));
    expect(result.current.selectedStaff).toBe(staff[1]);

    act(() => result.current.removeSelectedRecord(task.id));
    expect(result.current.selectedRecord).toBeNull();
    expect(result.current.selectedStaff).toBe(staff[1]);
  });
});

/** Selects among two staff members, signed in as the first. */
function renderSelection() {
  return renderHook(() => useTaskSelection({ staff, currentUserId: staff[0].id }));
}
