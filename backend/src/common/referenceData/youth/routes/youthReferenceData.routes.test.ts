import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../test/db.ts';
import { createTestSession } from '../../../test/fixtures/authFixtures.ts';

const app = buildApp();
let staffId: string;
let youthId: string;

beforeAll(async () => {
  staffId = (await seedTestUser({ role: 'staff' })).userId;
  youthId = (await seedTestUser({ role: 'youth', firstName: 'Reference', lastName: 'Youth' })).userId;
  await sql`INSERT INTO youth_profiles (user_id) VALUES (${youthId})`;
});

afterAll(async () => {
  await deleteTestUser(youthId);
  await deleteTestUser(staffId);
});

it('lists youth names only with read:youth_profiles', async () => {
  const get = async (permissions: string[]) => app.inject({
    method: 'GET', url: '/api/reference-data/youth', cookies: { session: await createTestSession(staffId, permissions) },
  });

  expect((await get(['write:youth_profiles', 'read:schools'])).statusCode).toBe(403);
  const response = await get(['read:youth_profiles']);
  expect(response.statusCode).toBe(200);
  expect(response.json()).toContainEqual({ id: youthId, firstName: 'Reference', lastName: 'Youth' });
});
