import type { StaffReference } from '../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';

/**
 * Builds a complete staff reference with scenario overrides.
 * @param overrides - Staff fields supplied by the test scenario.
 * @example makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' })
 */
export function makeStaffReference(overrides: Partial<StaffReference> = {}): StaffReference {
  return {
    id: 'staff-1',
    firstName: 'Zoe',
    lastName: 'Wilson',
    role: 'staff',
    writable: true,
    ...overrides,
  };
}
