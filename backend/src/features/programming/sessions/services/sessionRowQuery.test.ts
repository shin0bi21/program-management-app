import { expect, it } from 'vitest';
import crypto from 'crypto';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../common/test/db.ts';
import type { Session } from '../../../../contracts/programming/sessions/session.schemas.ts';
import { buildSessionFilters, getSessionRows } from './sessionRowQuery.ts';

const firstId = '00000000-0000-4000-8000-000000000011';
const secondId = '00000000-0000-4000-8000-000000000012';
const excludedId = '00000000-0000-4000-8000-000000000013';

it('leaves the source rows unrestricted when IDs are omitted', async () => {
  const rows = await buildSessionFilters(sessionRows(), {});

  expect(rows.map(row => row.id).sort()).toEqual([firstId, secondId]);
});

it('matches no rows for an explicitly empty ID filter', async () => {
  const rows = await buildSessionFilters(sessionRows(), { ids: [] });

  expect(rows).toEqual([]);
});

it('intersects IDs with other filters and cannot introduce rows absent from the source', async () => {
  const rows = await buildSessionFilters(sessionRows(), {
    ids: [firstId, secondId, excludedId],
    sessionTypes: ['Guest Speaker'],
    search: 'Beta',
  });
  const excludedRows = await buildSessionFilters(sessionRows(), { ids: [excludedId] });

  expect(rows).toEqual([
    expect.objectContaining({ id: secondId, title: 'Beta', sessionType: 'Guest Speaker' }),
  ]);
  expect(excludedRows).toEqual([]);
});

it('labels and filters sessions by the status shown on their rows', async () => {
  const account = await seedTestUser({ role: 'admin' });
  const user: AccessTokenPayload = {
    userId: account.userId, email: account.email, role: account.role,
    permissions: ['read:sessions'], tokenType: 'access', jti: crypto.randomUUID(), iat: 0, exp: 1,
  };
  const [program] = await sql<{ id: string }[]>`
    INSERT INTO programs (title) VALUES (${`Session statuses ${crypto.randomUUID()}`}) RETURNING id
  `;
  const [dates] = await sql<{ startsOn: string; endsOn: string }[]>`
    SELECT (CURRENT_DATE - 7)::text AS starts_on, (CURRENT_DATE + 7)::text AS ends_on
  `;
  const { cycleId } = await seedTestProgramCycle({ programId: program.id, ...dates });

  try {
    const sessions = await sql<{ id: string }[]>`
      INSERT INTO program_sessions (program_id, cycle_id, title, date, start_time, end_time, cancelled_at)
      VALUES
        (${program.id}, ${cycleId}, 'Upcoming', CURRENT_DATE, TIME '17:00', TIME '18:00', NULL),
        (${program.id}, ${cycleId}, 'Completed', CURRENT_DATE - 1, TIME '17:00', TIME '18:00', NULL),
        (${program.id}, ${cycleId}, 'Cancelled', CURRENT_DATE + 1, TIME '17:00', TIME '18:00', NOW())
      RETURNING id
    `;
    const ids = sessions.map(session => session.id);
    const cases = [
      { title: 'Upcoming', status: 'upcoming', statusLabel: 'Upcoming' },
      { title: 'Completed', status: 'completed', statusLabel: 'Completed' },
      { title: 'Cancelled', status: 'cancelled', statusLabel: 'Cancelled' },
    ] as const;

    for (const row of cases) {
      const matches = await buildSessionFilters(getSessionRows(user), { ids, statuses: [row.status] });

      expect(matches).toEqual([expect.objectContaining(row)]);
    }
  } finally {
    await sql`DELETE FROM program_sessions WHERE program_id = ${program.id}`;
    await deleteTestProgramCycle(program.id, cycleId);
    await sql`DELETE FROM programs WHERE id = ${program.id}`;
    await deleteTestUser(user.userId);
  }
});

/**
 * Supplies canonical session rows with two IDs for isolated SQL filter assertions.
 * @returns An unexecuted projection with no persistent fixture records.
 * @example await sessionRows() // Alpha (Regular) and Beta (Guest Speaker)
 */
function sessionRows() {
  return sql<Session[]>`
    SELECT
      fixture.id,
      fixture.title,
      CURRENT_DATE + 1 AS date,
      '17:00'::text AS start_time,
      '19:00'::text AS end_time,
      NULL::timestamptz AS cancelled_at,
      NULL::text AS description,
      '00000000-0000-4000-8000-000000000001'::uuid AS cycle_id,
      fixture.session_type,
      'Cycle'::text AS cycle,
      '00000000-0000-4000-8000-000000000002'::uuid AS program_id,
      'Program'::text AS program,
      TRUE AS enrollment_required,
      'upcoming'::text AS status,
      'Upcoming'::text AS status_label,
      TRUE AS movable
    FROM (VALUES
      (${firstId}::uuid, 'Alpha', 'Regular'::session_type),
      (${secondId}::uuid, 'Beta', 'Guest Speaker'::session_type)
    ) fixture(id, title, session_type)
  `;
}
