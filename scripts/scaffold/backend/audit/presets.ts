// Transaction and test bodies printed by the backend audit scaffold.
export const auditPresets = new Map<string, (table: string) => string>([
  ['save', renderSave],
  ['update', renderUpdate],
  ['delete', renderDelete],
  ['test', renderAuditTest],
]);

/** Returns the save outline. @example renderSave('schools') */
function renderSave(table: string): string {
  return `// Full save for a table with an id primary key and base audit columns.
return sql.begin(async tx => {
  const trx = asTransactionSql(tx);
  const transactionId = crypto.randomUUID();

  // 1. Authorize creation or lock the existing record in the caller's write scope.
  let previous: RecordRow | undefined;
  if (id) {
    [previous] = await trx<RecordRow[]>\`
      \${getWritableRecordRows(trx, user, id)}
      FOR UPDATE OF record
    \`;
    if (!previous) throw new NotFoundError('Record not found');
  } else {
    await assertCreateAccess(trx, user, input);
  }

  // 2. Validate relationships and map only fields this user may change.
  const oldData = previous ? await getAuditSnapshot(trx, previous) : null;
  const values = await getEditableValues(trx, user, input);
  const [written] = await upsertRecord(trx, '${table}', values, { id, userId: user.userId });
  if (!written) throw new InternalServerError('Record save returned no row');

  // 3. Read the canonical saved row and record the change before commit.
  const [saved] = await getSavedRecordRows(trx, written.id);
  if (!saved) throw new InternalServerError('Saved record is unavailable');
  const newData = await getAuditSnapshot(trx, saved);
  await audit(trx, user.userId, transactionId, '${table}', saved.id, previous ? 'UPDATE' : 'INSERT', oldData, newData);
  return saved;
});
`;
}

/** Returns the update outline. @example renderUpdate('schools') */
function renderUpdate(table: string): string {
  return `// Existing-only command, including a soft removal or lifecycle transition.
return sql.begin(async tx => {
  const trx = asTransactionSql(tx);
  const transactionId = crypto.randomUUID();

  // 1. Lock the target and check the transition against the saved state.
  const [previous] = await trx<RecordRow[]>\`
    \${getWritableRecordRows(trx, user, id)}
    FOR UPDATE OF record
  \`;
  if (!previous) throw new NotFoundError('Record not found');
  const oldData = await getAuditSnapshot(trx, previous);
  const values = await getTransitionValues(trx, user, previous, input);

  // 2. Change only the command's fields and record the acting user.
  await trx\`
    UPDATE ${table}
    SET \${trx(values)}, \${updateRowAudit(trx, user.userId)}
    WHERE id = \${previous.id}
  \`;

  // 3. Read the saved state through the same transaction.
  const [saved] = await getSavedRecordRows(trx, previous.id);
  if (!saved) throw new InternalServerError('Updated record is unavailable');
  const newData = await getAuditSnapshot(trx, saved);
  await audit(trx, user.userId, transactionId, '${table}', saved.id, 'UPDATE', oldData, newData);
  return saved;
});
`;
}

/** Returns the delete outline. @example renderDelete('schools') */
function renderDelete(table: string): string {
  return `// Physical deletion of a row with an id primary key.
await sql.begin(async tx => {
  const trx = asTransactionSql(tx);
  const transactionId = crypto.randomUUID();

  // 1. Lock the authorized target and retain relationships before removal.
  const [previous] = await trx<RecordRow[]>\`
    \${getWritableRecordRows(trx, user, id)}
    FOR UPDATE OF record
  \`;
  if (!previous) throw new NotFoundError('Record not found');
  await assertRecordRemovable(trx, previous);
  const oldData = await getAuditSnapshot(trx, previous);

  // 2. Delete the locked row and use the identity returned by the database.
  const [removed] = await trx<{ id: string }[]>\`
    DELETE FROM ${table}
    WHERE id = \${previous.id}
    RETURNING id
  \`;
  if (!removed) throw new InternalServerError('Record deletion returned no row');
  await audit(trx, user.userId, transactionId, '${table}', removed.id, 'DELETE', oldData, null);
});
`;
}

/** Returns the audit test outline. @example renderAuditTest('schools') */
function renderAuditTest(table: string): string {
  return `// Seed the starting row directly, run one service command, and inspect its event.
// Set expectedOld and expectedNew from fixture values, using null on the absent side.
const events = await sql\`
  SELECT transaction_id, user_id, action, old_data, new_data
  FROM audit_log
  WHERE table_name = '${table}' AND record_id = \${recordId}
\`;
expect(events).toEqual([{
  transactionId: expect.any(String),
  userId: actorId,
  action: expectedAction,
  oldData: expectedOld,
  newData: expectedNew,
}]);
// For multiple events, order by created_at across transactions or a snapshot key within one transaction (audit_log.id is random).
// Keep one aggregate event per mutation; query transaction_id across tables only when a workflow spans distinct domain aggregates.
`;
}
