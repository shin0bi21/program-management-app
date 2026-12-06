import type { StaffReference } from '../../common/features/referenceData/api/referenceData.api';

/**
 * Builds a complete staff reference with scenario overrides and a derived display name.
 * @param overrides - Staff fields supplied by the test scenario.
 * @example makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' })
 */
export function makeStaffReference(overrides: Partial<StaffReference> = {}): StaffReference {
  const firstName = overrides.firstName ?? 'Zoe';
  const lastName = overrides.lastName ?? 'Wilson';

  return {
    id: 'staff-1',
    firstName,
    lastName,
    name: `${firstName} ${lastName}`.trim(),
    role: 'staff',
    writable: true,
    ...overrides,
  };
}
