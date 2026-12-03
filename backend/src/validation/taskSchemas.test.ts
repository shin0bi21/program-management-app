import { setTaskSchema, taskCalendarQuerySchema, taskListQuerySchema, taskParamsSchema } from './taskSchemas';

const taskFields = {
  title: 'Workshop supplies',
  category: 'outreach',
  staffId: '00000000-0000-4000-8000-000000000001',
};

it('requires both dates when saving a task', () => {
  const result = setTaskSchema.safeParse({ body: taskFields });

  expect(result.error?.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: ['body', 'startDate'] }),
    expect.objectContaining({ path: ['body', 'dueDate'] }),
  ]));
});

it('rejects a due date before the start date', () => {
  const result = setTaskSchema.safeParse({
    body: { ...taskFields, startDate: '2026-08-11', dueDate: '2026-08-10' },
  });

  expect(result.error?.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: ['body', 'dueDate'], message: 'Due date must be on or after start date' }),
  ]));
});

it('rejects malformed task IDs', () => {
  const result = taskParamsSchema.safeParse({ params: { id: 'not-a-uuid' } });

  expect(result.error?.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: ['params', 'id'] }),
  ]));
});

it.each([
  { name: 'list', schema: taskListQuerySchema },
  { name: 'calendar', schema: taskCalendarQuerySchema },
])('rejects invalid cycle IDs and the obsolete active status in $name filters', ({ schema }) => {
  const range = { start: '2026-08-10', end: '2026-08-10' };
  const result = schema.safeParse({ query: { ...range, cycleIds: 'invalid', statuses: 'active' } });

  expect(result.error?.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: ['query', 'cycleIds', 0] }),
    expect.objectContaining({ path: ['query', 'statuses', 0] }),
  ]));
});
