import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../test/db.ts';
import { createTestSession } from '../../../test/fixtures/authFixtures.ts';

const app = buildApp();
let staffId: string;
let cycle: { id: string; title: string; startsOn: string; endsOn: string };

beforeAll(async () => {
  staffId = (await seedTestUser({ role: 'staff' })).userId;
  const [seeded] = await sql<Array<typeof cycle>>`
    INSERT INTO program_cycles (title, starts_on, ends_on)
    VALUES (${`Reference cycle ${crypto.randomUUID()}`}, CURRENT_DATE - 1, CURRENT_DATE + 7)
    RETURNING id, title, starts_on::text, ends_on::text
  `;
  if (!seeded) throw new Error('Failed to seed cycle');
  cycle = seeded;
});

afterAll(async () => {
  await sql`DELETE FROM program_cycles WHERE id = ${cycle.id}`;
  await deleteTestUser(staffId);
});

it('lists cycles with their dates and status for any signed-in user', async () => {
  const session = await createTestSession(staffId, []);
  const response = await app.inject({ method: 'GET', url: '/api/reference-data/cycles', cookies: { session } });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toContainEqual({ ...cycle, status: 'active' });
});
