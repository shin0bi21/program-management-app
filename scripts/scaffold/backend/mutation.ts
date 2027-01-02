// Service and route outlines for the backend mutation scaffold.
import {
  DELETE_ROW_HELPER,
  DELETE_STATUS_CODE,
  INSERT_ROW_HELPER,
  LOCK_ROW_HELPER,
  UPDATE_ROW_HELPER,
} from '../../architecture/backend.ts';

export const mutationPresets = new Map<string, (table: string) => string>([
  ['save', renderSave],
  ['update', renderUpdate],
  ['delete', renderDelete],
]);

/** Returns the shared constants and lock helper outline. @example renderSetup('schools') */
function renderSetup(table: string): string {
  return `// After all imports, define table, not-found message, and 409 constraint messages; rename RECORD_ to the <DOMAIN>_ prefix.
const RECORD_TABLE = '${table}';
const RECORD_NOT_FOUND = 'Record not found';
const RECORD_FORBIDDEN = 'You can only change your own records';
const RECORD_CONSTRAINTS: ConstraintErrors = {
  ${table}_name_key: 'A record with this name already exists',
};

// Keep the locked row's ID second; pass any parent ID or user after it: lockRecord(trx, id, ...rest).
// A row outside the read policy is 404. Drop the writable check when everyone who can see a record can change it.
async function lockRecord(trx: TransactionSql, id: string, user: SessionUser) {
  const record = await ${LOCK_ROW_HELPER}(trx, RECORD_TABLE, id, () => getRecordRows(user, trx\`record.id = \${id}\`, trx), RECORD_NOT_FOUND);
  if (!record.writable) throw new ForbiddenError(RECORD_FORBIDDEN);

  return record;
}`;
}

/** Returns the single-flow save outline (POST / and PUT /:id). @example renderSave('schools') */
function renderSave(table: string): string {
  return `${renderSetup(table)}

// POST / -> setRecord(input, user) | PUT /:id -> setRecord(input, user, id)
return transaction(user.userId, async trx => {
  if (id !== undefined) await lockRecord(trx, id, user);

  const row = id === undefined
    ? await ${INSERT_ROW_HELPER}(trx, RECORD_TABLE, input)
    : await ${UPDATE_ROW_HELPER}(trx, RECORD_TABLE, input, id);
  return validateRow(await getRecordRows(user, trx\`record.id = \${row.id}\`, trx), RECORD_TABLE);
}, RECORD_CONSTRAINTS);
`;
}

/** Returns the targeted sub-route update outline (PATCH /:id/<change>) for status transitions or side effects. @example renderUpdate('schools') */
function renderUpdate(table: string): string {
  return `${renderSetup(table)}

// PATCH /:id/<change> -> setRecord<Change>(id, input, user)
return transaction(user.userId, async trx => {
  const previous = await lockRecord(trx, id, user);

  // Check the transition against the saved state, then update only this endpoint's fields.
  if (previous.status === 'closed') throw new ConflictError('Closed records cannot change status');
  const row = await ${UPDATE_ROW_HELPER}(trx, RECORD_TABLE, { status: input.status }, id);
  return validateRow(await getRecordRows(user, trx\`record.id = \${row.id}\`, trx), RECORD_TABLE);
}, RECORD_CONSTRAINTS);
`;
}

/** Returns the delete service and route outline (DELETE /:id -> 204). @example renderDelete('schools') */
function renderDelete(table: string): string {
  return `${renderSetup(table)}

// Service: DELETE /:id -> deleteRecord(id, user)
// Deletes the row outright, not a soft removal; lockRecord locks and authorizes it first.
await transaction(user.userId, async trx => {
  await lockRecord(trx, id, user);
  await ${DELETE_ROW_HELPER}(trx, RECORD_TABLE, id);
}, RECORD_CONSTRAINTS);

// Route: always respond with ${DELETE_STATUS_CODE} and no body.
app.delete('/:id', { preValidation: write, schema: recordParamsSchema }, async (request, reply) => {
  await deleteRecord(request.params.id, request.user);
  return reply.code(${DELETE_STATUS_CODE}).send();
});
`;
}
