import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { preferenceKeySchema, type PreferenceValue } from '../preference.schemas.ts';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../common/test/db.ts';
import { generateToken } from '../../../../common/test/fixtures/authFixtures.ts';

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
    firstToken = generateToken(first.userId, first.role, first.email);
    secondToken = generateToken(second.userId, second.role, second.email);
  });

  afterAll(async () => {
    await deleteTestUser(firstUserId);
    await deleteTestUser(secondUserId);
  });

  it('returns null before the current user saves a preference', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/preferences/youth-profile-filters', headers: { authorization: `Bearer ${firstToken}` } });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toBeNull();
  });

  it('persists validated preferences independently for each user', async () => {
    const [program] = await sql<{ id: string }[]>`
      SELECT id FROM programs ORDER BY title LIMIT 1
    `;
    const value: PreferenceValue = {
      search: '',
      filters: { programIds: [program.id], cycleIds: [], schoolIds: [] },
    };

    const saved = await app.inject({ method: 'PUT', url: '/api/preferences/youth-profile-filters', headers: { authorization: `Bearer ${firstToken}` }, payload: value });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual(value);

    const restored = await app.inject({ method: 'GET', url: '/api/preferences/youth-profile-filters', headers: { authorization: `Bearer ${firstToken}` } });
    expect(restored.json()).toEqual(value);

    const otherUser = await app.inject({ method: 'GET', url: '/api/preferences/youth-profile-filters', headers: { authorization: `Bearer ${secondToken}` } });
    expect(otherUser.json()).toBeNull();
  });

  it.each(preferenceKeySchema.options)('validates the unified preference contract for %s', async key => {
    const path = `/api/preferences/${key}`;
    const authorization = `Bearer ${firstToken}`;
    const value: PreferenceValue = {
      search: 'planning',
      filters: { statuses: ['active'] },
    };

    const missingFiltersSave = await app.inject({ method: 'PUT', url: path, headers: { authorization: authorization }, payload: { search: 'planning' } });
    expect(missingFiltersSave.statusCode).toBe(400);

    const nonArrayFilterSave = await app.inject({ method: 'PUT', url: path, headers: { authorization: authorization }, payload: { ...value, filters: { search: 'planning', statuses: ['active'] } } });
    expect(nonArrayFilterSave.statusCode).toBe(400);

    const devicePrefsSave = await app.inject({ method: 'PUT', url: path, headers: { authorization: authorization }, payload: {
        ...value,
        view: 'table',
        sorting: { key: 'name', direction: 'desc' },
        columnWidths: { name: 180 },
        hiddenColumns: ['email'],
      } });
    expect(devicePrefsSave.statusCode).toBe(400);

    const saved = await app.inject({ method: 'PUT', url: path, headers: { authorization: authorization }, payload: value });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual(value);

    const restored = await app.inject({ method: 'GET', url: path, headers: { authorization: authorization } });
    expect(restored.json()).toEqual(value);

    const [row] = await sql<Array<{ value: PreferenceValue }>>`
      SELECT value FROM user_preferences
      WHERE user_id = ${firstUserId} AND preference_key = ${key}
    `;
    expect(row.value).toEqual(value);
  });

  it('rejects unknown or retired preference keys and malformed preference bodies', async () => {
    for (const invalidKey of ['unknown', 'lead-filters', 'expression-interest-filters']) {
      expect((await app.inject({ method: 'GET', url: `/api/preferences/${invalidKey}`, headers: { authorization: `Bearer ${firstToken}` } })).statusCode).toBe(400);
    }

    expect((await app.inject({ method: 'PUT', url: '/api/preferences/youth-profile-filters', headers: { authorization: `Bearer ${firstToken}` }, payload: [] })).statusCode).toBe(400);
  });
});
