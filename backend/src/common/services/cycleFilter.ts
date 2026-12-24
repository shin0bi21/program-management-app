import { sql, type QuerySql } from '../db/client.ts';

type SqlFragment = ReturnType<typeof sql>;

/**
 * Matches rows whose date or inclusive date range overlaps any selected program cycle.
 * An empty cycle selection leaves rows unrestricted.
 * @param cycleIds - Selected cycle IDs; empty returns TRUE.
 * @param startDate - SQL expression for the row's date or range start.
 * @param endDate - SQL expression for the row's range end; defaults to startDate for single-date rows.
 * @param query - Database client; pass trx inside a transaction.
 * @example cycleOverlapFilter(filterValues.cycleIds, sql`task.start_date`, sql`task.due_date`)
 */
export function cycleOverlapFilter(
  cycleIds: readonly string[],
  startDate: SqlFragment,
  endDate: SqlFragment = startDate,
  query: QuerySql = sql,
) {
  if (!cycleIds.length) return query`TRUE`;

  return query`EXISTS (
    SELECT 1
    FROM program_cycles selected_cycle
    WHERE selected_cycle.id = ANY(${query.array([...cycleIds])}::uuid[])
      AND ${startDate} <= selected_cycle.ends_on
      AND ${endDate} >= selected_cycle.starts_on
  )`;
}
