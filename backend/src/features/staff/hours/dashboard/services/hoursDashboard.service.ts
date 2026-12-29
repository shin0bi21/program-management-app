import { sql } from '../../../../../common/db/client.ts';
import { InternalServerError, NotFoundError } from '../../../../../common/errors.ts';
import { staffReadScope } from '../../../../../common/policies/staff.policies.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import type { Hours } from '../../common/contracts/hours.schemas.ts';
import type { HoursCycleSummaryQuery, HoursPayPeriodQuery } from '../contracts/hoursDashboard.schemas.ts';

type HoursCategoryTotal = Pick<Hours, 'category' | 'categoryLabel' | 'hours'>;

/**
 * Summarizes accessible staff hours for the pay period containing the requested date.
 * @param user - Signed-in user; staff outside their read scope total zero hours.
 * @param query - Staff member and optional date; omission uses the database's current date.
 * @example getHoursPayPeriodData(user, { staffId }) // current pay-period total and breakdown
 */
export async function getHoursPayPeriodData(user: SessionUser, query: HoursPayPeriodQuery) {
  // 1. Find the pay period independently of the dashboard's selected cycle.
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

  // 2. Summarize every entry within the pay period, regardless of cycle membership.
  const rows = await sql<HoursCategoryTotal[]>`
    SELECT
      entry.category,
      category.name AS category_label,
      SUM(entry.hours)::double precision AS hours
    FROM time_entries entry
    INNER JOIN program_categories category ON category.id = entry.category
    WHERE entry.staff_id = ${query.staffId}
      AND ${staffReadScope(user, sql`entry.staff_id`)}
      AND entry.date BETWEEN ${payPeriod.periodStart}::date AND ${payPeriod.periodEnd}::date
    GROUP BY entry.category, category.name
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
 * @param user - Signed-in user; staff outside their read scope total zero hours.
 * @param query - Staff member and cycle whose entries contribute to the average.
 * @example getHoursCycleSummaryData(user, { staffId, cycleId }) // cycle average and breakdown
 */
export async function getHoursCycleSummaryData(user: SessionUser, query: HoursCycleSummaryQuery) {
  // 1. Count elapsed pay periods, capped at the cycle's inclusive end date.
  const [cycle] = await sql<Array<{ startsOn: string; endsOn: string; periodCount: number }>>`
    SELECT starts_on, ends_on,
      ((GREATEST(starts_on, LEAST(ends_on, CURRENT_DATE)) - starts_on) / 14) + 1 AS period_count
    FROM program_cycles
    WHERE id = ${query.cycleId}
  `;
  if (!cycle) throw new NotFoundError('Hours cycle summary not found');

  // 2. Average the cycle's category totals over its elapsed periods.
  const rows = await sql<HoursCategoryTotal[]>`
    SELECT
      entry.category,
      category.name AS category_label,
      SUM(entry.hours)::double precision AS hours
    FROM time_entries entry
    INNER JOIN program_categories category ON category.id = entry.category
    WHERE entry.staff_id = ${query.staffId}
      AND ${staffReadScope(user, sql`entry.staff_id`)}
      AND entry.date BETWEEN ${cycle.startsOn}::date AND ${cycle.endsOn}::date
    GROUP BY entry.category, category.name
  `;
  const breakdown = buildBreakdown(rows, cycle.periodCount);
  return {
    periodCount: cycle.periodCount,
    averageHours: breakdown.reduce((total, item) => total + item.hours, 0),
    breakdown,
  };
}

/**
 * Averages positive category totals and orders the largest contribution first.
 * @param rows - Labeled database category totals in hours.
 * @param periodCount - Positive elapsed-period count; omit for unaveraged totals.
 * @example buildBreakdown([{ category: 'meeting', categoryLabel: 'Meeting', hours: 4 }], 2) // [{ category: 'meeting', categoryLabel: 'Meeting', hours: 2 }]
 */
function buildBreakdown(rows: HoursCategoryTotal[], periodCount = 1) {
  return rows
    .filter(row => row.hours > 0)
    .map(row => ({ ...row, hours: row.hours / periodCount }))
    .sort((left, right) => right.hours - left.hours || left.categoryLabel.localeCompare(right.categoryLabel));
}
