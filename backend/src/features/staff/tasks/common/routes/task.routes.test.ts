import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../../app.ts';
import { getProgramCategories } from '../../../../../common/referenceData/programs/services/programCategoryReferenceData.service.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';
import { clearTaskRecords, createTaskFixture, deleteTaskFixture, taskInput, type TaskFixture } from '../../../../../common/test/fixtures/taskFixtures.ts';
import { TASK_SCHEDULE_OPTIONS, TASK_STATUS_OPTIONS } from '../contracts/task.schemas.ts';

const app = buildApp();

describe('Task routes', () => {
  let fixture: TaskFixture;
  let cookies: { session: string };
  beforeAll(async () => {
    fixture = await createTaskFixture();
    cookies = { session: await createTestSession(fixture.firstStaff.userId) };
  });
  afterEach(async () => { await clearTaskRecords(fixture); });
  afterAll(async () => { await deleteTaskFixture(fixture); });

  it('lists the task categories, statuses, and schedules', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/tasks/reference-data', cookies });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      categories: await getProgramCategories(),
      statuses: TASK_STATUS_OPTIONS,
      schedules: TASK_SCHEDULE_OPTIONS,
    });
  });

  it('rejects malformed IDs, unknown statuses, and incomplete tasks', async () => {
    const url = `/api/tasks/${crypto.randomUUID()}`;
    const responses = [
      await app.inject({ method: 'DELETE', url: '/api/tasks/not-a-uuid', cookies }),
      await app.inject({ method: 'PATCH', url: `${url}/status`, cookies, payload: { status: 'active' } }),
      await app.inject({ method: 'PUT', url, cookies, payload: { title: 'Dates only', startDate: fixture.date } }),
    ];

    expect(responses.map(response => response.statusCode)).toEqual([400, 400, 400]);
  });

  it('creates, reads, edits, closes, and deletes a task', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/tasks', cookies, payload: taskInput(fixture) });
    expect(created.statusCode).toBe(201);
    const url = `/api/tasks/${created.json().id}`;

    const table = await app.inject({ method: 'GET', url: '/api/tasks', cookies });
    const assigned = await app.inject({ method: 'GET', url: '/api/tasks/assigned', cookies });
    const calendar = await app.inject({ method: 'GET', url: '/api/tasks/calendar', cookies, query: { start: fixture.date, end: fixture.date } });
    expect(table.json().rows).toEqual([created.json()]);
    expect(assigned.json()).toEqual([created.json()]);
    expect(calendar.json()).toEqual([created.json()]);

    const edited = await app.inject({ method: 'PUT', url, cookies, payload: taskInput(fixture, { title: 'Edited task' }) });
    expect(edited.statusCode).toBe(200);
    expect(edited.json()).toEqual({ ...created.json(), title: 'Edited task' });

    const closed = await app.inject({ method: 'PATCH', url: `${url}/status`, cookies, payload: { status: 'closed' } });
    expect(closed.statusCode).toBe(200);
    expect(closed.json()).toMatchObject({ title: 'Edited task', status: 'closed' });

    const deleted = await app.inject({ method: 'DELETE', url, cookies });
    expect(deleted.statusCode).toBe(204);
    expect(deleted.body).toBe('');
  });
});
