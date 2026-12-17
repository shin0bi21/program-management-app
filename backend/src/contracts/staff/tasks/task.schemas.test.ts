import { expect, it } from 'vitest';
import { setTaskSchema, taskCalendarQuerySchema, taskListQuerySchema, taskParamsSchema } from './task.schemas.ts';

const taskFields = {
  title: 'Workshop supplies',
  category: 'outreach',
  programId: '00000000-0000-4000-8000-000000000002',
  staffId: '00000000-0000-4000-8000-000000000001',
};

it.each([
  ['startDate', { dueDate: '2026-08-10' }],
  ['dueDate', { startDate: '2026-08-10' }],
  ['startDate', { startDate: null, dueDate: '2026-08-10' }],
  ['dueDate', { startDate: '2026-08-10', dueDate: null }],
])('requires a valid %s when saving a task', (field, dates) => {
  const result = setTaskSchema.body.safeParse({ ...taskFields, ...dates });

  expect(result.error?.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: [field] }),
  ]));
});

it.each([undefined, null])('requires a program when its input is %s', programId => {
  const result = setTaskSchema.body.safeParse({ ...taskFields, programId, startDate: '2026-08-10', dueDate: '2026-08-10' });

  expect(result.error?.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: ['programId'] }),
  ]));
});

it('rejects a due date before the start date', () => {
  const result = setTaskSchema.body.safeParse({ ...taskFields, startDate: '2026-08-11', dueDate: '2026-08-10' });

  expect(result.error?.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: ['dueDate'], message: 'Due date must be on or after start date' }),
  ]));
});

it('rejects malformed task IDs', () => {
  const result = taskParamsSchema.params.safeParse({ id: 'not-a-uuid' });

  expect(result.error?.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: ['id'] }),
  ]));
});

it.each([
  { name: 'list', schema: taskListQuerySchema },
  { name: 'calendar', schema: taskCalendarQuerySchema },
])('rejects invalid cycle IDs and the obsolete active status in $name filters', ({ schema }) => {
  const range = { start: '2026-08-10', end: '2026-08-10' };
  const result = schema.querystring.safeParse({ ...range, cycleIds: 'invalid', statuses: 'active' });

  expect(result.error?.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: ['cycleIds', 0] }),
    expect.objectContaining({ path: ['statuses', 0] }),
  ]));
});
