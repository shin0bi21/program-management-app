// Service outlines printed by the backend mutation scaffold.
export const mutationPresets = new Map<string, (table: string) => string>([
  ['save', renderSave],
  ['update', renderUpdate],
  ['delete', renderDelete],
]);

/** Returns the shared constants and lock helper outline. @example renderSetup('schools') */
function renderSetup(table: string): string {
  return `// After all imports, define table, not-found message, and 409 constraint messages.
const RECORD_TABLE = '${table}';
const RECORD_NOT_FOUND = 'Record not found';
const RECORD_CONSTRAINTS: ConstraintErrors = {
  ${table}_name_key: 'A record with this name already exists',
};

// Keep the locked row's ID second; pass any parent ID or user after it: lockRecord(trx, id, ...rest).
function lockRecord(trx: TransactionSql, id: string) {
  return lockRow(
    trx,
    RECORD_TABLE,
    id,
    () => getRecordRows(trx\`record.id = \${id}\`, trx),
    RECORD_NOT_FOUND,
  );
}`;
}

/** Returns the single-flow save outline (POST / and PATCH /:id). @example renderSave('schools') */
function renderSave(table: string): string {
  return `${renderSetup(table)}

// POST / -> setRecord(input, user) | PATCH /:id -> setRecord(input, user, id)
return transaction(user.userId, async trx => {
  if (id) await lockRecord(trx, id);

  const row = await setRow(trx, RECORD_TABLE, input, id);
  return validateRow(await getRecordRows(trx\`record.id = \${row.id}\`, trx), RECORD_TABLE);
}, RECORD_CONSTRAINTS);
`;
}

/** Returns the targeted sub-route update outline (PATCH /:id/<part>) for status transitions or side effects. @example renderUpdate('schools') */
function renderUpdate(table: string): string {
  return `${renderSetup(table)}

// PATCH /:id/<part> -> setRecord<Part>(id, input, user)
return transaction(user.userId, async trx => {
  const previous = await lockRecord(trx, id);

  // Check the transition against the saved state, then update only this endpoint's fields.
  if (previous.status === 'closed') throw new ConflictError('Closed records cannot change status');
  const row = await setRow(trx, RECORD_TABLE, { status: input.status }, id);
  return validateRow(await getRecordRows(trx\`record.id = \${row.id}\`, trx), RECORD_TABLE);
}, RECORD_CONSTRAINTS);
`;
}

/** Returns the delete outline (DELETE /:id). @example renderDelete('schools') */
function renderDelete(table: string): string {
  return `${renderSetup(table)}

// DELETE /:id -> deleteRecord(id, user)
// Deletes the row outright, not a soft removal; lockRecord locks and authorizes it first.
await transaction(user.userId, async trx => {
  await lockRecord(trx, id);
  await deleteRow(trx, RECORD_TABLE, id);
}, RECORD_CONSTRAINTS);
`;
}
