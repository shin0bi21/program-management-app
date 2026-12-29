import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../../app.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';
import {
  createHoursFixture, clearHoursRecords, deleteHoursFixture, hoursInput, type HoursFixture,
} from '../../../../../common/test/fixtures/hoursFixtures.ts';
import { getProgramCategories } from '../../../../../common/referenceData/services/programCategoryReferenceData.service.ts';

const app = buildApp();

describe('Hours HTTP boundary', () => {
  let fixture: HoursFixture;
  let token: string;
  beforeAll(async () => {
    fixture = await createHoursFixture();
    token = await createTestSession(fixture.firstStaff.userId);
  });
  afterEach(async () => { await clearHoursRecords(fixture); });
  afterAll(async () => { await deleteHoursFixture(fixture); });

  it('requires explicit read/write capabilities', async () => {
    const readOnly = await createTestSession(fixture.firstStaff.userId, ['read:hours']);
    const writeOnly = await createTestSession(fixture.firstStaff.userId, ['write:hours']);
    const referenceData = await app.inject({ method: 'GET', url: '/api/hours/reference-data', cookies: { session: readOnly } });
    expect(referenceData.statusCode).toBe(200);
    expect(referenceData.json()).toEqual({ categories: await getProgramCategories() });
    expect((await app.inject({ method: 'GET', url: '/api/hours', cookies: { session: writeOnly } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/hours', cookies: { session: readOnly }, payload: hoursInput(fixture) })).statusCode).toBe(403);
  });

  it('wires create, read, update, move, and delete requests to their canonical responses', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/hours', cookies: { session: token }, payload: hoursInput(fixture) });
    expect(created.statusCode).toBe(201);
    const id: string = created.json().id;
    const table = await app.inject({ method: 'GET', url: '/api/hours', cookies: { session: token } });
    expect(table.statusCode).toBe(200);
    expect(table.json().rows).toEqual([created.json()]);

    const updated = await app.inject({
      method: 'PUT',
      url: `/api/hours/${id}`,
      cookies: { session: token },
      payload: hoursInput(fixture, { note: '  HTTP edit  ' }),
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toEqual({ ...created.json(), note: 'HTTP edit' });
    const moved = await app.inject({ method: 'PUT', url: `/api/hours/${id}`, cookies: { session: token }, payload: hoursInput(fixture, { date: fixture.placementDate, note: 'HTTP edit' }) });
    expect(moved.statusCode).toBe(200);
    expect(moved.json()).toEqual(expect.objectContaining({ id, date: fixture.placementDate, note: 'HTTP edit' }));
    const deleted = await app.inject({ method: 'DELETE', url: `/api/hours/${id}`, cookies: { session: token } });
    expect(deleted.statusCode).toBe(204);
    expect(deleted.body).toBe('');
  });

  it('rejects incomplete edits and fields outside the save contract', async () => {
    const endpoint = `/api/hours/${crypto.randomUUID()}`;
    const invalidEdits = [
      { date: fixture.placementDate },
      { ...hoursInput(fixture), id: crypto.randomUUID() },
      { ...hoursInput(fixture), cycleId: fixture.activeCycleId },
      { ...hoursInput(fixture), type: 'session' },
    ];
    for (const input of invalidEdits) {
      const response = await app.inject({ method: 'PUT', url: endpoint, cookies: { session: token }, payload: input });
      expect(response.statusCode).toBe(400);
    }

    const incomplete = await app.inject({ method: 'POST', url: '/api/hours', cookies: { session: token }, payload: { hours: 1 } });
    expect(incomplete.statusCode).toBe(400);
  });

  it('returns logged hours for a calendar range spanning more than one year', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/hours', cookies: { session: token }, payload: hoursInput(fixture) });
    expect(created.statusCode).toBe(201);

    const calendar = await app.inject({ method: 'GET', url: '/api/hours/calendar', cookies: { session: token }, query: { start: '2000-01-01', end: fixture.date } });

    expect(calendar.statusCode).toBe(200);
    expect(calendar.json()).toEqual([created.json()]);
  });

  it('rejects an incomplete calendar range at the HTTP boundary', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/hours/calendar', cookies: { session: token }, query: { start: fixture.date } });

    expect(response.statusCode).toBe(400);
  });

  it('returns pay-period totals and cycle averages for logged hours', async () => {
    const { firstStaff, activeCycleId, date } = fixture;
    const staffId = firstStaff.userId;
    const created = await app.inject({ method: 'POST', url: '/api/hours', cookies: { session: token }, payload: hoursInput(fixture, { hours: 2 }) });
    expect(created.statusCode).toBe(201);

    const payPeriod = await app.inject({ method: 'GET', url: '/api/hours/pay-period', cookies: { session: token }, query: { staffId, date } });
    const cycleSummary = await app.inject({ method: 'GET', url: '/api/hours/cycle-summary', cookies: { session: token }, query: { staffId, cycleId: activeCycleId } });

    const breakdown = [{ category: 'meeting', categoryLabel: 'Meeting', hours: 2 }];
    expect(payPeriod.statusCode).toBe(200);
    expect(payPeriod.json()).toEqual(expect.objectContaining({ totalHours: 2, breakdown }));
    expect(cycleSummary.statusCode).toBe(200);
    expect(cycleSummary.json()).toEqual({ periodCount: 1, averageHours: 2, breakdown });
  });

  it('validates entry IDs and cycle selections', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/hours?cycleIds=not-a-uuid', cookies: { session: token } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: '/api/hours/not-a-uuid', cookies: { session: token } })).statusCode).toBe(400);
  });

  it('rejects incomplete and unsupported creation fields', async () => {
    for (const input of [
      hoursInput(fixture, { note: ' ' }),
      { ...hoursInput(fixture), category: 'unknown' },
      { ...hoursInput(fixture), programId: null },
      { ...hoursInput(fixture), sessionId: crypto.randomUUID() },
    ]) {
      const response = await app.inject({ method: 'POST', url: '/api/hours', cookies: { session: token }, payload: input });
      expect(response.statusCode).toBe(400);
    }
  });

  it('validates summary inputs and requires read permission on both summary routes', async () => {
    const invalid = await app.inject({ method: 'GET', url: '/api/hours/cycle-summary', cookies: { session: token }, query: { staffId: fixture.firstStaff.userId } });
    expect(invalid.statusCode).toBe(400);

    const noRead = await createTestSession(fixture.firstStaff.userId, []);
    for (const path of [
      `/api/hours/pay-period?staffId=${fixture.firstStaff.userId}`,
      `/api/hours/cycle-summary?staffId=${fixture.firstStaff.userId}&cycleId=${fixture.activeCycleId}`,
    ]) {
      expect((await app.inject({ method: 'GET', url: path, cookies: { session: noRead } })).statusCode).toBe(403);
    }
  });

  it('applies the staff guards before writes and dashboard reads', async () => {
    const { secondStaff, unrelatedStaff, activeCycleId } = fixture;
    const cookies = { session: token };
    const forOther = await app.inject({ method: 'POST', url: '/api/hours', cookies, payload: hoursInput(fixture, { staffId: secondStaff.userId }) });
    const hiddenSummary = await app.inject({ method: 'GET', url: '/api/hours/cycle-summary', cookies, query: { staffId: unrelatedStaff.userId, cycleId: activeCycleId } });

    expect(forOther.statusCode).toBe(403);
    expect(hiddenSummary.statusCode).toBe(404);
  });
});
