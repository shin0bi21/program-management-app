import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from '../../../../../common/test/db.ts';
import { NotFoundError } from '../../../../../common/errors.ts';
import {
  createHoursFixture, clearHoursRecords, deleteHoursFixture, type HoursFixture,
} from '../../../../../common/test/fixtures/hoursFixtures.ts';
import { getHoursCycleSummaryData, getHoursPayPeriodData } from './hoursDashboard.service.ts';

describe('Hours dashboard queries', () => {
  let fixture: HoursFixture;
  beforeAll(async () => { fixture = await createHoursFixture(); });
  afterEach(async () => { await clearHoursRecords(fixture); });
  afterAll(async () => { await deleteHoursFixture(fixture); });

  it('keeps pay-period totals independent of cycle averages', async () => {
    const { firstStaff, activeCycleId, upcomingDate, date } = fixture;
    const [period] = await sql<Array<{ periodStart: string; periodEnd: string }>>`
      SELECT ends_on AS period_start, ends_on + 13 AS period_end FROM program_cycles WHERE id = ${activeCycleId}
    `;
    if (!period) throw new Error('Expected active cycle period');
    await sql`INSERT INTO time_entries (staff_id, program_id, category, date, hours, note) VALUES
      (${firstStaff.userId}, ${fixture.programId}, 'meeting', ${period.periodStart}, 2, 'Current meeting'),
      (${firstStaff.userId}, ${fixture.programId}, 'outreach', ${date}, 3, 'Current outreach'),
      (${firstStaff.userId}, ${fixture.programId}, 'meeting', ${upcomingDate}, 1, 'Other cycle in period')`;

    expect(await getHoursPayPeriodData(firstStaff.auth, { staffId: firstStaff.userId, date: period.periodStart })).toEqual({
      ...period, totalHours: 3, breakdown: [{ category: 'meeting', categoryLabel: 'Meeting', hours: 3 }],
    });
    expect(await getHoursCycleSummaryData(firstStaff.auth, { staffId: firstStaff.userId, cycleId: activeCycleId })).toEqual({
      periodCount: 1, averageHours: 5, breakdown: [{ category: 'outreach', categoryLabel: 'Outreach', hours: 3 }, { category: 'meeting', categoryLabel: 'Meeting', hours: 2 }],
    });
  });

  it('loads a requested pay period without a selected cycle', async () => {
    const { firstStaff, activeCycleId, upcomingDate } = fixture;
    const [current] = await sql<Array<{ periodStart: string; periodEnd: string }>>`
      SELECT starts_on AS period_start, starts_on + 13 AS period_end FROM program_cycles WHERE id = ${activeCycleId}
    `;
    const [requested] = await sql<Array<{ periodStart: string; periodEnd: string }>>`
      SELECT ${upcomingDate}::date AS period_start, ${upcomingDate}::date + 13 AS period_end
    `;
    expect(await getHoursPayPeriodData(firstStaff.auth, { staffId: firstStaff.userId })).toEqual(expect.objectContaining(current));
    expect(await getHoursPayPeriodData(firstStaff.auth, { staffId: firstStaff.userId, date: upcomingDate }))
      .toEqual(expect.objectContaining(requested));
  });

  it('keeps pay-period data available when cycles overlap', async () => {
    const { firstStaff, activeCycleId } = fixture;
    const [overlap] = await sql<Array<{ id: string }>>`
      INSERT INTO program_cycles (title, starts_on, ends_on)
      SELECT 'Overlapping Hours', starts_on, ends_on FROM program_cycles WHERE id = ${activeCycleId} RETURNING id
    `;
    if (!overlap) throw new Error('Expected overlapping cycle');
    try {
      expect(await getHoursPayPeriodData(firstStaff.auth, { staffId: firstStaff.userId }))
        .toEqual(expect.objectContaining({ totalHours: 0 }));
    } finally {
      await sql`DELETE FROM program_cycles WHERE id = ${overlap.id}`;
    }
  });

  it('reads shared staff summaries without matching entry metadata', async () => {
    const { firstStaff, secondStaff, activeCycleId, date } = fixture;
    await sql`INSERT INTO time_entries (staff_id, program_id, category, date, hours, note)
      VALUES (${secondStaff.userId}, ${fixture.programId}, 'meeting', ${date}, 2, 'Shared overview')`;
    expect(await getHoursPayPeriodData(firstStaff.auth, { staffId: secondStaff.userId }))
      .toEqual(expect.objectContaining({ totalHours: 2, breakdown: [{ category: 'meeting', categoryLabel: 'Meeting', hours: 2 }] }));
    expect(await getHoursCycleSummaryData(firstStaff.auth, { staffId: secondStaff.userId, cycleId: activeCycleId }))
      .toEqual(expect.objectContaining({ averageHours: 2 }));
  });

  it('totals zero hours for staff outside the read scope', async () => {
    const { firstStaff, unrelatedStaff, admin, activeCycleId, date } = fixture;
    await sql`INSERT INTO time_entries (staff_id, program_id, category, date, hours, note)
      VALUES (${unrelatedStaff.userId}, ${fixture.programId}, 'meeting', ${date}, 2, 'Hidden overview')`;
    const staffId = unrelatedStaff.userId;

    expect(await getHoursPayPeriodData(firstStaff.auth, { staffId }))
      .toEqual(expect.objectContaining({ totalHours: 0, breakdown: [] }));
    expect(await getHoursCycleSummaryData(firstStaff.auth, { staffId, cycleId: activeCycleId }))
      .toEqual(expect.objectContaining({ averageHours: 0, breakdown: [] }));
    expect(await getHoursPayPeriodData(admin.auth, { staffId })).toEqual(expect.objectContaining({ totalHours: 2 }));
    expect(await getHoursCycleSummaryData(admin.auth, { staffId, cycleId: activeCycleId }))
      .toEqual(expect.objectContaining({ averageHours: 2 }));
  });

  it('returns empty summaries and conceals missing cycles or unavailable pay periods', async () => {
    const { firstStaff, activeCycleId } = fixture;
    expect(await getHoursPayPeriodData(firstStaff.auth, { staffId: firstStaff.userId }))
      .toEqual(expect.objectContaining({ totalHours: 0, breakdown: [] }));
    expect(await getHoursCycleSummaryData(firstStaff.auth, { staffId: firstStaff.userId, cycleId: activeCycleId }))
      .toEqual({ periodCount: 1, averageHours: 0, breakdown: [] });
    await expect(getHoursCycleSummaryData(firstStaff.auth, {
      staffId: firstStaff.userId, cycleId: '00000000-0000-4000-8000-000000000000',
    })).rejects.toBeInstanceOf(NotFoundError);
    await expect(getHoursPayPeriodData(firstStaff.auth, { staffId: firstStaff.userId, date: '0001-01-01' }))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});
