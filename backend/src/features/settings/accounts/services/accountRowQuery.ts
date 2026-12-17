import { sql } from '../../../../common/db/client.ts';
import { accountRoleScope } from '../policies/account.policies.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { Users, UserCredentials } from '../../../../common/types/database.ts';
import type { DbRow } from '../../../../common/types/db.ts';
import type { AccountQuery } from '../../../../contracts/settings/accounts/account.schemas.ts';
import { normalizeSearch } from '../../../../common/utils/normalizeSearch.ts';

export type AccountRow =
  DbRow<Pick<Users, 'id' | 'first_name' | 'last_name' | 'created_at'>> &
  DbRow<Pick<UserCredentials, 'email' | 'status'>> & {
    role: string;
    programIds: string[];
  };

const accountRowColumns = sql`
  u.id,
  u.first_name,
  u.last_name,
  u.created_at,

  uc.email,
  uc.status,

  ur.name AS role,

  ARRAY(
    SELECT assignment.program_id
    FROM user_program_assignments assignment
    WHERE assignment.user_id = u.id
    ORDER BY assignment.program_id
  ) AS program_ids
`;

const accountRowFrom = sql`
  FROM users u
  INNER JOIN user_credentials uc ON uc.user_id = u.id
  INNER JOIN user_roles ur ON ur.id = u.role_id
`;

/**
 * Builds rows for table and calendar items.
 * @param appliedFilters - SQL filters supplied by the service.
 * @param query - Database client; pass trx inside a transaction.
 * @example getAccountRows(appliedFilters, trx)
 */
export function getAccountRows(appliedFilters = sql`TRUE`, query = sql) {
  return query<AccountRow[]>`
    SELECT ${accountRowColumns}
    ${accountRowFrom}
    WHERE ${appliedFilters}
  `;
}

/**
 * Builds filters for table and calendar items.
 * @param user - User whose role limits visible accounts.
 * @param filterValues - Validated role, status, and search selections.
 * @example buildAccountFilters(user, filterValues) // scoped account filters
 */
export function buildAccountFilters(user: AccessTokenPayload, filterValues: AccountQuery) {
  // 1. Collect the selected filters.
  const filters = [];
  if (filterValues.roles.length) {
    filters.push(sql`ur.name = ANY(${sql.array(filterValues.roles)}::text[])`);
  }
  if (filterValues.statuses.length) {
    filters.push(sql`uc.status = ANY(${sql.array(filterValues.statuses)}::account_status[])`);
  }
  if (filterValues.search) {
    const search = normalizeSearch(filterValues.search);
    filters.push(sql`CONCAT_WS(' ', u.first_name, u.last_name, uc.email) ILIKE ${search} ESCAPE '\\'`);
  }

  // 2. Apply the filters within account access.
  let appliedFilters = accountRoleScope(user, sql`ur.name`);
  for (const filter of filters) {
    appliedFilters = sql`${appliedFilters} AND ${filter}`;
  }
  return appliedFilters;
}
