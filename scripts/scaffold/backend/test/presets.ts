// Each outline exercises one backend owner using feature-specific fixtures.
export const testPresets = new Map<string, string>([
  ['service', renderServiceTests()],
  ['query', renderQueryTests()],
  ['policy', renderPolicyTests()],
  ['route', renderRouteTests()],
]);

/** Returns the service test outline. @example renderServiceTests() */
function renderServiceTests(): string {
  return `import { expect, it } from 'vitest';

it('persists the requested change and preserves unrelated fields', async () => {
  const { actor, record, input } = await seedEditableRecord();
  const saved = await updateRecordState(record.id, input, actor);
  const stored = await readStoredRecord(record.id);

  expect(saved).toMatchObject({ id: record.id, title: input.title });
  expect(stored).toMatchObject({ title: input.title, state: record.state });
});

it('preserves stored state when the command is rejected', async () => {
  const { actor, record, invalidTransition } = await seedConflictingRecord();
  const before = await readStoredRecord(record.id);

  await expect(updateRecordState(record.id, invalidTransition, actor)).rejects.toThrow(ConflictError);
  expect(await readStoredRecord(record.id)).toEqual(before);
});
`;
}

/** Returns the query test outline. @example renderQueryTests() */
function renderQueryTests(): string {
  return `import { expect, it } from 'vitest';

it('returns matching rows inside the caller scope', async () => {
  const { reader, filters, matching, filteredOut, outsideScope } = await seedQueryRecords();
  const rows = await listRecords(filters, reader);
  const ids = rows.map(row => row.id);

  expect(rows).toContainEqual(expect.objectContaining({ id: matching.id, title: matching.title }));
  expect(ids).not.toContain(filteredOut.id);
  expect(ids).not.toContain(outsideScope.id);
});

it('returns an empty collection when no records match', async () => {
  const { reader, emptyFilter } = await seedQueryRecords();
  expect(await listRecords(emptyFilter, reader)).toEqual([]);
});
`;
}

/** Returns the policy test outline. @example renderPolicyTests() */
function renderPolicyTests(): string {
  return `import { expect, it } from 'vitest';

it('grants access through the stored relationship', async () => {
  const { assignedUser, record } = await seedScopedRecord();
  await expect(assertRecordAccess(assignedUser, record.id)).resolves.toBeUndefined();
});

it('denies access to an unrelated user', async () => {
  const { unrelatedUser, record } = await seedScopedRecord();
  await expect(assertRecordAccess(unrelatedUser, record.id)).rejects.toThrow(scopeError);
});
`;
}

/** Returns the route test outline. @example renderRouteTests() */
function renderRouteTests(): string {
  return `import { expect, it } from 'vitest';

it('requires authentication', async () => {
  const { request } = await seedRouteRequest();
  const response = await app.inject(request);
  expect(response.statusCode).toBe(401);
});

it('requires the endpoint capability', async () => {
  const { request, headersWithoutCapability } = await seedRouteRequest();
  const response = await app.inject({ ...request, headers: headersWithoutCapability });
  expect(response.statusCode).toBe(403);
});

it('rejects invalid input', async () => {
  const { request, authorizedHeaders, invalidPayload } = await seedRouteRequest();
  const response = await app.inject({ ...request, headers: authorizedHeaders, payload: invalidPayload });
  expect(response.statusCode).toBe(400);
});

it('returns the public response', async () => {
  const { request, authorizedHeaders, expectedStatus, expectedBody } = await seedRouteRequest();
  const response = await app.inject({ ...request, headers: authorizedHeaders });
  expect(response.statusCode).toBe(expectedStatus);
  expect(response.json()).toMatchObject(expectedBody);
});
`;
}
