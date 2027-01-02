import type { Account } from '../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';

/**
 * Builds a complete active administrator account.
 * @param overrides - Account fields supplied by the test scenario.
 * @example makeAccount({ role: 'staff', roleLabel: 'Staff' }) // an active staff account
 */
export function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 'account-1',
    firstName: 'Alice',
    lastName: 'Admin',
    email: 'alice@example.com',
    role: 'admin',
    roleLabel: 'Admin',
    status: 'active',
    statusLabel: 'Active',
    createdAt: '2026-01-01T00:00:00.000Z',
    programIds: [],
    ...overrides,
  };
}
