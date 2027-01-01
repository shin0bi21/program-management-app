import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { makeHoursItem } from '../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import useHoursSelection from './useHoursSelection';

const staff = [
  makeStaffReference(),
  makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' }),
];
const entry = makeHoursItem({ staffId: 'staff-2' });

describe('useHoursSelection', () => {
  it('starts on the signed-in user, then follows the clicked entry or staff member', () => {
    const { result } = renderSelection();
    expect(result.current.selectedStaff).toBe(staff[0]);

    act(() => result.current.selectRecord(entry));
    expect(result.current.selectedRecord).toBe(entry);
    expect(result.current.selectedStaff).toBe(staff[1]);

    act(() => result.current.selectStaff(staff[0]));
    expect(result.current.selectedRecord).toBeNull();
    expect(result.current.selectedStaff).toBe(staff[0]);
  });

  it('follows the selected entry to a new staff member and stays there after a delete', () => {
    const { result } = renderSelection();
    act(() => result.current.selectRecord({ ...entry, staffId: 'staff-1' }));

    act(() => result.current.updateSelectedRecord(entry));
    expect(result.current.selectedStaff).toBe(staff[1]);

    act(() => result.current.removeSelectedRecord(entry.id));
    expect(result.current.selectedRecord).toBeNull();
    expect(result.current.selectedStaff).toBe(staff[1]);
  });
});

/** Selects among two staff members, signed in as the first. */
function renderSelection() {
  return renderHook(() => useHoursSelection({ staff, currentUserId: staff[0].id }));
}
