import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { preferenceKeySchema, type PreferenceValue } from '../../src/validation/preferenceSchemas';
import { createApp } from '../shared/app';
import { deleteTestUser, seedTestUser, sql } from '../shared/db';
import { generateToken } from '../shared/tokenHelpers';

const app = createApp();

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
    const response = await request(app)
      .get('/api/preferences/youth-profile-filters')
      .set('Authorization', `Bearer ${firstToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toBeNull();
  });

  it('persists validated preferences independently for each user', async () => {
    const [program] = await sql<{ id: string }[]>`
      SELECT id FROM programs ORDER BY title LIMIT 1
    `;
    const value: PreferenceValue = {
      search: '',
      filters: { programIds: [program.id], cycleIds: [], schoolIds: [] },
    };

    const saved = await request(app)
      .put('/api/preferences/youth-profile-filters')
      .set('Authorization', `Bearer ${firstToken}`)
      .send(value);
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual(value);

    const restored = await request(app)
      .get('/api/preferences/youth-profile-filters')
      .set('Authorization', `Bearer ${firstToken}`);
    expect(restored.body).toEqual(value);

    const otherUser = await request(app)
      .get('/api/preferences/youth-profile-filters')
      .set('Authorization', `Bearer ${secondToken}`);
    expect(otherUser.body).toBeNull();
  });

  it.each(preferenceKeySchema.options)('validates the unified preference contract for %s', async key => {
    const path = `/api/preferences/${key}`;
    const authorization = `Bearer ${firstToken}`;
    const value: PreferenceValue = {
      search: 'planning',
      filters: { statuses: ['active'] },
    };

    const missingFiltersSave = await request(app)
      .put(path)
      .set('Authorization', authorization)
      .send({ search: 'planning' });
    expect(missingFiltersSave.status).toBe(400);

    const nonArrayFilterSave = await request(app)
      .put(path)
      .set('Authorization', authorization)
      .send({ ...value, filters: { search: 'planning', statuses: ['active'] } });
    expect(nonArrayFilterSave.status).toBe(400);

    const devicePrefsSave = await request(app)
      .put(path)
      .set('Authorization', authorization)
      .send({
        ...value,
        view: 'table',
        sorting: { key: 'name', direction: 'desc' },
        columnWidths: { name: 180 },
        hiddenColumns: ['email'],
      });
    expect(devicePrefsSave.status).toBe(400);

    const saved = await request(app)
      .put(path)
      .set('Authorization', authorization)
      .send(value);
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual(value);

    const restored = await request(app)
      .get(path)
      .set('Authorization', authorization);
    expect(restored.body).toEqual(value);

    const [row] = await sql<Array<{ value: PreferenceValue }>>`
      SELECT value FROM user_preferences
      WHERE user_id = ${firstUserId} AND preference_key = ${key}
    `;
    expect(row.value).toEqual(value);
  });

  it('rejects unknown or retired preference keys and malformed preference bodies', async () => {
    for (const invalidKey of ['unknown', 'lead-filters', 'expression-interest-filters']) {
      expect((await request(app)
        .get(`/api/preferences/${invalidKey}`)
        .set('Authorization', `Bearer ${firstToken}`)).status).toBe(400);
    }

    expect((await request(app)
      .put('/api/preferences/youth-profile-filters')
      .set('Authorization', `Bearer ${firstToken}`)
      .send([])).status).toBe(400);
  });
});
