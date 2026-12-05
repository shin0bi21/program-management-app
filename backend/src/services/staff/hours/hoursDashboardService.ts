import { sql } from '../../../db/client';
import { InternalServerError, NotFoundError } from '../../../errors';
import type { AccessTokenPayload } from '../../../types/auth';
import type { HoursCycleSummaryQuery, HoursPayPeriodQuery } from '../../../validation/hoursSchemas';
import { getStaffReferenceData } from '../../referenceData/staffReferenceData';
import { getHoursCategoryLabel } from './hoursReferenceData';
import type { Hours } from './hoursRowQuery';

type HoursCategoryTotal = Pick<Hours, 'category' | 'hours'>;

/**
 * Summarizes accessible staff hours for the pay period containing the requested date.
 * @param user - User whose staff access is enforced.
 * @param query - Staff member and optional date; omission uses the database's current date.
 * @example getHoursPayPeriodData(user, { staffId }) // current pay-period total and breakdown
 */
export async function getHoursPayPeriodData(user: AccessTokenPayload, query: HoursPayPeriodQuery) {
  // 1. Check access to the staff member.
  await assertStaffReadAccess(user, query.staffId);

  // 2. Find the pay period independently of the dashboard's selected cycle.
  const [payPeriod] = await sql<Array<{ periodStart: string; periodEnd: string }>>`
    WITH anchor AS (
      SELECT starts_on + ((COALESCE(${query.date ?? null}::date, CURRENT_DATE) - starts_on) / 14) * 14 AS period_start
      FROM program_cycles
      WHERE starts_on <= COALESCE(${query.date ?? null}::date, CURRENT_DATE)
      ORDER BY starts_on DESC, id
      LIMIT 1
    )
    SELECT period_start, (period_start + 13) AS period_end
    FROM anchor
  `;
  if (!payPeriod) {
    if (query.date) throw new NotFoundError('Hours pay period not found');

    throw new InternalServerError('Expected a program cycle to have started before the requested pay period.');
  }

  // 3. Summarize every entry within the pay period, regardless of cycle membership.
  const rows = await sql<HoursCategoryTotal[]>`
    SELECT
      category,
      SUM(hours)::double precision AS hours
    FROM time_entries
    WHERE staff_id = ${query.staffId}
      AND date BETWEEN ${payPeriod.periodStart}::date AND ${payPeriod.periodEnd}::date
    GROUP BY category
  `;
  const breakdown = buildBreakdown(rows);
  return {
    ...payPeriod,
    totalHours: breakdown.reduce((total, item) => total + item.hours, 0),
    breakdown,
  };
}

/**
 * Summarizes accessible staff hours as a biweekly average for one cycle.
 * @param user - User whose staff access is enforced.
 * @param query - Staff member and cycle whose entries contribute to the average.
 * @example getHoursCycleSummaryData(user, { staffId, cycleId }) // cycle average and breakdown
 */
export async function getHoursCycleSummaryData(user: AccessTokenPayload, query: HoursCycleSummaryQuery) {
  // 1. Check access to the staff member before exposing cycle data.
  await assertStaffReadAccess(user, query.staffId);

  // 2. Count elapsed pay periods, capped at the cycle's inclusive end date.
  const [cycle] = await sql<Array<{ periodCount: number }>>`
    SELECT ((GREATEST(
      starts_on,
      LEAST(ends_on, CURRENT_DATE)
    ) - starts_on) / 14) + 1 AS period_count
    FROM program_cycles
    WHERE id = ${query.cycleId}
  `;
  if (!cycle) throw new NotFoundError('Hours cycle summary not found');

  // 3. Average the cycle's category totals over its elapsed periods.
  const rows = await sql<HoursCategoryTotal[]>`
    SELECT
      category,
      SUM(hours)::double precision AS hours
    FROM time_entries
    WHERE staff_id = ${query.staffId}
      AND cycle_id = ${query.cycleId}
    GROUP BY category
  `;
  const breakdown = buildBreakdown(rows, cycle.periodCount);
  return {
    periodCount: cycle.periodCount,
    averageHours: breakdown.reduce((total, item) => total + item.hours, 0),
    breakdown,
  };
}

/**
 * Conceals summaries for staff outside the user's Hours visibility.
 * @param user - User whose readable staff determine access.
 * @param staffId - Requested staff member ID.
 * @example await assertStaffReadAccess(user, staffId) // throws 404 for an unrelated staff member
 */
async function assertStaffReadAccess(user: AccessTokenPayload, staffId: string) {
  const readableStaff = await getStaffReferenceData(user, 'hours');
  if (!readableStaff.some(staffMember => staffMember.id === staffId)) {
    throw new NotFoundError('Hours overview not found');
  }
}

/**
 * Keys and labels positive category totals and orders the largest contribution first.
 * @param rows - Database category totals in hours.
 * @param periodCount - Positive elapsed-period count; omit for unaveraged totals.
 * @example buildBreakdown([{ category: 'meeting', hours: 4 }], 2) // [{ category: 'meeting', label: 'Meeting', hours: 2 }]
 */
function buildBreakdown(rows: HoursCategoryTotal[], periodCount = 1) {
  return rows
    .filter(row => row.hours > 0)
    .map(row => ({ category: row.category, label: getHoursCategoryLabel(row.category), hours: row.hours / periodCount }))
    .sort((left, right) => right.hours - left.hours || left.label.localeCompare(right.label));
}
