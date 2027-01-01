import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../../app.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';
import {
  createHoursFixture, clearHoursRecords, deleteHoursFixture, hoursInput, type HoursFixture,
} from '../../../../../common/test/fixtures/hoursFixtures.ts';

const app = buildApp();

describe('GET /api/hours/:id/audit', () => {
  let fixture: HoursFixture;
  let adminToken: string;

  beforeAll(async () => {
    fixture = await createHoursFixture();
    adminToken = await createTestSession(fixture.admin.userId);
  });
  afterAll(async () => {
    await clearHoursRecords(fixture);
    await deleteHoursFixture(fixture);
  });

  it('rejects a malformed entry ID', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/hours/invalid/audit', cookies: { session: adminToken } });

    expect(response.statusCode).toBe(400);
  });

  it('returns the saves made to the entry', async () => {
    const input = hoursInput(fixture);
    const created = await app.inject({ method: 'POST', url: '/api/hours', cookies: { session: adminToken }, payload: input });
    expect(created.statusCode).toBe(201);
    const { id } = created.json();
    await app.inject({ method: 'PUT', url: `/api/hours/${id}`, cookies: { session: adminToken }, payload: { ...input, note: 'Corrected' } });

    const response = await app.inject({ method: 'GET', url: `/api/hours/${id}/audit`, cookies: { session: adminToken } });

    expect(response.statusCode).toBe(200);
    const save = { id: expect.any(String), createdAt: expect.any(String), createdBy: 'Test User' };
    expect(response.json()).toEqual([
      { ...save, action: 'edit', changes: [{ table: 'Hours', field: 'Note', old: 'Hours fixture', new: 'Corrected' }] },
      { ...save, action: 'create', changes: expect.any(Array) },
    ]);
  });
});
