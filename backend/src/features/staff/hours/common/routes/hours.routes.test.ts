import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../../app.ts';
import { generateToken } from '../../../../../common/test/fixtures/authFixtures.ts';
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
    token = generateToken(fixture.firstStaff.userId, 'staff', fixture.firstStaff.email);
  });
  afterEach(async () => { await clearHoursRecords(fixture); });
  afterAll(async () => { await deleteHoursFixture(fixture); });

  it('requires authentication and explicit read/write capabilities', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/hours/table' })).statusCode).toBe(401);
    const readOnly = generateToken(fixture.firstStaff.userId, 'staff', fixture.firstStaff.email, ['read:hours']);
    const writeOnly = generateToken(fixture.firstStaff.userId, 'staff', fixture.firstStaff.email, ['write:hours']);
    const referenceData = await app.inject({ method: 'GET', url: '/api/hours/reference-data', headers: { authorization: `Bearer ${readOnly}` } });
    expect(referenceData.statusCode).toBe(200);
    expect(referenceData.json()).toEqual({ categories: await getProgramCategories() });
    expect((await app.inject({ method: 'GET', url: '/api/hours/table', headers: { authorization: `Bearer ${writeOnly}` } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/hours', headers: { authorization: `Bearer ${readOnly}` }, payload: hoursInput(fixture) })).statusCode).toBe(403);
  });

  it('wires create, read, update, placement and delete requests to their canonical responses', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/hours', headers: { authorization: `Bearer ${token}` }, payload: hoursInput(fixture) });
    expect(created.statusCode).toBe(201);
    const id: string = created.json().id;
    const table = await app.inject({ method: 'GET', url: '/api/hours/table', headers: { authorization: `Bearer ${token}` } });
    expect(table.statusCode).toBe(200);
    expect(table.json().rows).toEqual([created.json()]);

    const updated = await app.inject({
      method: 'PUT',
      url: `/api/hours/${id}`,
      headers: { authorization: `Bearer ${token}` },
      payload: hoursInput(fixture, { note: '  HTTP edit  ' }),
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toEqual({ ...created.json(), note: 'HTTP edit' });
    const moved = await app.inject({ method: 'PATCH', url: `/api/hours/${id}/placement`, headers: { authorization: `Bearer ${token}` }, payload: { date: fixture.placementDate } });
    expect(moved.statusCode).toBe(200);
    expect(moved.json()).toEqual(expect.objectContaining({ id, date: fixture.placementDate }));
    const deleted = await app.inject({ method: 'DELETE', url: `/api/hours/${id}`, headers: { authorization: `Bearer ${token}` } });
    expect(deleted.statusCode).toBe(204);
    expect(deleted.body).toBe('');
  });

  it('rejects partial PUT updates, empty placements, and fields outside the save contract', async () => {
    const endpoint = `/api/hours/${crypto.randomUUID()}`;
    const invalidEdits = [
      {},
      { note: 'Only note' },
      { ...hoursInput(fixture), id: crypto.randomUUID() },
      { ...hoursInput(fixture), cycleId: fixture.activeCycleId },
      { ...hoursInput(fixture), type: 'session' },
      { ...hoursInput(fixture), sessionId: crypto.randomUUID() },
    ];
    for (const input of invalidEdits) {
      const response = await app.inject({ method: 'PUT', url: endpoint, headers: { authorization: `Bearer ${token}` }, payload: input });
      expect(response.statusCode).toBe(400);
    }

    for (const input of [{}, { date: fixture.placementDate, note: 'Extra' }]) {
      const response = await app.inject({ method: 'PATCH', url: `${endpoint}/placement`, headers: { authorization: `Bearer ${token}` }, payload: input });
      expect(response.statusCode).toBe(400);
    }

    const incomplete = await app.inject({ method: 'POST', url: '/api/hours', headers: { authorization: `Bearer ${token}` }, payload: { hours: 1 } });
    expect(incomplete.statusCode).toBe(400);
  });

  it('returns logged hours for a calendar range spanning more than one year', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/hours', headers: { authorization: `Bearer ${token}` }, payload: hoursInput(fixture) });
    expect(created.statusCode).toBe(201);

    const calendar = await app.inject({ method: 'GET', url: '/api/hours/calendar', headers: { authorization: `Bearer ${token}` }, query: { start: '2000-01-01', end: fixture.date } });

    expect(calendar.statusCode).toBe(200);
    expect(calendar.json()).toEqual([created.json()]);
  });

  it('rejects an incomplete calendar range at the HTTP boundary', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/hours/calendar', headers: { authorization: `Bearer ${token}` }, query: { start: fixture.date } });

    expect(response.statusCode).toBe(400);
  });

  it('returns pay-period totals and cycle averages for logged hours', async () => {
    const { firstStaff, activeCycleId, date } = fixture;
    const staffId = firstStaff.userId;
    const created = await app.inject({ method: 'POST', url: '/api/hours', headers: { authorization: `Bearer ${token}` }, payload: hoursInput(fixture, { hours: 2 }) });
    expect(created.statusCode).toBe(201);

    const payPeriod = await app.inject({ method: 'GET', url: '/api/hours/pay-period', headers: { authorization: `Bearer ${token}` }, query: { staffId, date } });
    const cycleSummary = await app.inject({ method: 'GET', url: '/api/hours/cycle-summary', headers: { authorization: `Bearer ${token}` }, query: { staffId, cycleId: activeCycleId } });

    const breakdown = [{ category: 'meeting', categoryLabel: 'Meeting', hours: 2 }];
    expect(payPeriod.statusCode).toBe(200);
    expect(payPeriod.json()).toEqual(expect.objectContaining({ totalHours: 2, breakdown }));
    expect(cycleSummary.statusCode).toBe(200);
    expect(cycleSummary.json()).toEqual({ periodCount: 1, averageHours: 2, breakdown });
  });

  it('validates entry IDs and cycle selections', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/hours/table?cycleIds=not-a-uuid', headers: { authorization: `Bearer ${token}` } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: '/api/hours/not-a-uuid', headers: { authorization: `Bearer ${token}` } })).statusCode).toBe(400);
  });

  it('rejects incomplete and unsupported creation fields', async () => {
    for (const input of [
      hoursInput(fixture, { note: ' ' }),
      { ...hoursInput(fixture), category: 'unknown' },
      { ...hoursInput(fixture), programId: null },
      { ...hoursInput(fixture), sessionId: crypto.randomUUID() },
    ]) {
      const response = await app.inject({ method: 'POST', url: '/api/hours', headers: { authorization: `Bearer ${token}` }, payload: input });
      expect(response.statusCode).toBe(400);
    }
  });

  it('validates summary inputs and requires read permission on both summary routes', async () => {
    const invalid = await app.inject({ method: 'GET', url: '/api/hours/cycle-summary', headers: { authorization: `Bearer ${token}` }, query: { staffId: fixture.firstStaff.userId } });
    expect(invalid.statusCode).toBe(400);

    const noRead = generateToken(fixture.firstStaff.userId, 'staff', fixture.firstStaff.email, []);
    for (const path of [
      `/api/hours/pay-period?staffId=${fixture.firstStaff.userId}`,
      `/api/hours/cycle-summary?staffId=${fixture.firstStaff.userId}&cycleId=${fixture.activeCycleId}`,
    ]) {
      expect((await app.inject({ method: 'GET', url: path, headers: { authorization: `Bearer ${noRead}` } })).statusCode).toBe(403);
    }
  });

  it('applies the staff guards before writes and dashboard reads', async () => {
    const { secondStaff, unrelatedStaff, activeCycleId } = fixture;
    const headers = { authorization: `Bearer ${token}` };
    const forOther = await app.inject({ method: 'POST', url: '/api/hours', headers, payload: hoursInput(fixture, { staffId: secondStaff.userId }) });
    const hiddenSummary = await app.inject({ method: 'GET', url: '/api/hours/cycle-summary', headers, query: { staffId: unrelatedStaff.userId, cycleId: activeCycleId } });

    expect(forOther.statusCode).toBe(403);
    expect(hiddenSummary.statusCode).toBe(404);
  });
});
