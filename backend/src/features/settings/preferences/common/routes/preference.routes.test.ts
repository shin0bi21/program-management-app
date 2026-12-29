import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { preferenceKeySchema, type PreferenceValue } from '../contracts/preference.schemas.ts';
import { buildApp } from '../../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('User preferences API', () => {
  let firstUserId: string;
  let firstToken: string;
  let secondUserId: string;
  let secondToken: string;

  beforeAll(async () => {
    const first = await seedTestUser({ role: 'staff' });
    const second = await seedTestUser({ role: 'staff' });
    firstUserId = first.userId;
    secondUserId = second.userId;
    firstToken = await createTestSession(first.userId);
    secondToken = await createTestSession(second.userId);
  });

  beforeEach(async () => {
    await sql`DELETE FROM user_preferences WHERE user_id IN (${firstUserId}, ${secondUserId})`;
  });

  afterAll(async () => {
    await deleteTestUser(firstUserId);
    await deleteTestUser(secondUserId);
  });

  it('returns null before the current user saves a preference', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/preferences/youth-preferences', cookies: { session: firstToken } });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toBeNull();
  });

  it('persists validated preferences independently for each user', async () => {
    const [program] = await sql<{ id: string }[]>`
      SELECT id FROM programs ORDER BY title LIMIT 1
    `;
    if (!program) throw new Error('Expected seeded program');
    const value: PreferenceValue = {
      search: '',
      filters: { programIds: [program.id], cycleIds: [], schoolIds: [] },
    };

    const saved = await app.inject({ method: 'PUT', url: '/api/preferences/youth-preferences', cookies: { session: firstToken }, payload: value });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual(value);

    const restored = await app.inject({ method: 'GET', url: '/api/preferences/youth-preferences', cookies: { session: firstToken } });
    expect(restored.json()).toEqual(value);

    const otherUser = await app.inject({ method: 'GET', url: '/api/preferences/youth-preferences', cookies: { session: secondToken } });
    expect(otherUser.json()).toBeNull();
  });

  it.each(preferenceKeySchema.options)('validates the unified preference contract for %s', async key => {
    const path = `/api/preferences/${key}`;
    const cookies = { session: firstToken };
    const value: PreferenceValue = {
      search: 'planning',
      filters: { statuses: ['active'] },
    };

    const searchOnlySave = await app.inject({ method: 'PUT', url: path, cookies, payload: { search: 'planning' } });
    expect(searchOnlySave.statusCode).toBe(200);
    expect(searchOnlySave.json()).toEqual({ search: 'planning' });

    const filtersOnlySave = await app.inject({ method: 'PUT', url: path, cookies, payload: { filters: { statuses: ['active'] } } });
    expect(filtersOnlySave.statusCode).toBe(200);
    expect(filtersOnlySave.json()).toEqual({ filters: { statuses: ['active'] } });

    const unknownFieldSave = await app.inject({ method: 'PUT', url: path, cookies, payload: { ...value, extra: true } });
    expect(unknownFieldSave.statusCode).toBe(400);

    const nonArrayFilterSave = await app.inject({ method: 'PUT', url: path, cookies, payload: { ...value, filters: { search: 'planning', statuses: ['active'] } } });
    expect(nonArrayFilterSave.statusCode).toBe(400);

    const saved = await app.inject({ method: 'PUT', url: path, cookies, payload: value });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual(value);

    const restored = await app.inject({ method: 'GET', url: path, cookies });
    expect(restored.json()).toEqual(value);

    const [row] = await sql<Array<{ value: PreferenceValue }>>`
      SELECT value FROM user_preferences
      WHERE user_id = ${firstUserId} AND preference_key = ${key}
    `;
    expect(row?.value).toEqual(value);
  });

  it('rejects unknown preference keys and malformed preference bodies', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/preferences/unknown', cookies: { session: firstToken } })).statusCode).toBe(400);

    expect((await app.inject({ method: 'PUT', url: '/api/preferences/youth-preferences', cookies: { session: firstToken }, payload: [] })).statusCode).toBe(400);
  });
});
