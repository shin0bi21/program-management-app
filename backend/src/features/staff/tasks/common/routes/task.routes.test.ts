import { expect, it } from 'vitest';
import crypto from 'crypto';
import { buildApp } from '../../../../../app.ts';
import { getProgramCategories } from '../../../../../common/referenceData/programs/services/programCategoryReferenceData.service.ts';
import { deleteTestUser, seedTestUser } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';
import { TASK_SCHEDULE_OPTIONS, TASK_STATUS_OPTIONS } from '../contracts/task.schemas.ts';

const app = buildApp();

it('requires the matching capability on task reads and writes', async () => {
  const user = await seedTestUser({ role: 'admin' });
  try {
    const readOnly = await createTestSession(user.userId, ['read:tasks']);
    const writeOnly = await createTestSession(user.userId, ['write:tasks']);
    const endpoint = `/api/tasks/${crypto.randomUUID()}`;

    const deniedRead = await app.inject({ method: 'GET', url: '/api/tasks', cookies: { session: writeOnly } });
    const deniedReferenceData = await app.inject({ method: 'GET', url: '/api/tasks/reference-data', cookies: { session: writeOnly } });
    const deniedWrite = await app.inject({ method: 'PUT', url: endpoint, cookies: { session: readOnly }, payload: { startDate: '2026-08-10', dueDate: '2026-08-10' } });

    expect(deniedRead.statusCode).toBe(403);
    expect(deniedReferenceData.statusCode).toBe(403);
    expect(deniedWrite.statusCode).toBe(403);

    for (const url of ['/api/tasks', '/api/tasks/assigned', '/api/tasks/calendar?start=2026-08-10&end=2026-08-10']) {
      const response = await app.inject({ method: 'GET', url, cookies: { session: readOnly } });
      expect(response.statusCode, url).toBe(200);
    }

    const referenceData = await app.inject({ method: 'GET', url: '/api/tasks/reference-data', cookies: { session: readOnly } });
    expect(referenceData.statusCode).toBe(200);
    expect(referenceData.json()).toEqual({
      categories: await getProgramCategories(),
      statuses: TASK_STATUS_OPTIONS,
      schedules: TASK_SCHEDULE_OPTIONS,
    });
  } finally {
    await deleteTestUser(user.userId);
  }
});
