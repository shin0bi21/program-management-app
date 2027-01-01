import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../test/db.ts';
import { createTestSession } from '../../../test/fixtures/authFixtures.ts';

const app = buildApp();
let staffId: string;
let school: { id: string; name: string };

beforeAll(async () => {
  staffId = (await seedTestUser({ role: 'staff' })).userId;
  const [seeded] = await sql<Array<typeof school>>`
    INSERT INTO schools (name) VALUES (${`Reference school ${crypto.randomUUID()}`}) RETURNING id, name
  `;
  if (!seeded) throw new Error('Failed to seed school');
  school = seeded;
});

afterAll(async () => {
  await sql`DELETE FROM schools WHERE id = ${school.id}`;
  await deleteTestUser(staffId);
});

it('lists school names', async () => {
  const response = await app.inject({
    method: 'GET', url: '/api/reference-data/schools', cookies: { session: await createTestSession(staffId) },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toContainEqual(school);
});
