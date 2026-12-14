// Transaction bodies printed by the backend audit scaffold.
export const auditPresets = new Map<string, (table: string) => string>([
  ['save', renderSave],
  ['update', renderUpdate],
  ['delete', renderDelete],
]);

/** Returns the save outline. @example renderSave('schools') */
function renderSave(table: string): string {
  return `// At the top of the service, map the constraints its writes translate.
const RECORD_CONSTRAINTS: ConstraintErrors = {
  ${table}_name_key: {
    status: 409,
    message: 'A record with this name already exists',
  },
};

// Full save: create without an id, replace with one. saveRecord owns the tagged transaction,
// the previous-row read, and the canonical saved read; the audit triggers record the change.
return saveRecord({
  operation: 'setRecord',
  table: '${table}',
  userId: user.userId,
  id,
  notFound: 'Record not found',
  read: (trx, recordId) => getWritableRecordRows(trx, user, recordId),
  write: async (trx, previous) => {
    // A missing or unwritable id is already a NotFoundError; check access only when creating.
    if (!previous) await assertCreateAccess(trx, user, input);
    const values = await getEditableValues(trx, user, input);
    return upsertRecord(trx, '${table}', values, { id });
  },
}).catch(error => rethrowConstraintError(error, RECORD_CONSTRAINTS));
`;
}

/** Returns the update outline. @example renderUpdate('schools') */
function renderUpdate(table: string): string {
  return `// At the top of the service, map the constraints its writes translate.
const RECORD_CONSTRAINTS: ConstraintErrors = {
  ${table}_parent_id_fkey: {
    status: 404,
    message: 'Parent record not found',
  },
};

// Existing-only command, including a soft removal or lifecycle transition.
return updateRecord({
  operation: 'updateRecordState',
  table: '${table}',
  userId: user.userId,
  id,
  notFound: 'Record not found',
  read: (trx, recordId) => getWritableRecordRows(trx, user, recordId),
  write: async (trx, previous) => {
    // Check the transition against the saved state and change only the command's fields.
    const values = await getTransitionValues(trx, user, previous, input);
    return trx<{ id: string }[]>\`
      UPDATE ${table}
      SET \${trx(values)}
      WHERE id = \${id}
      RETURNING id
    \`;
  },
}).catch(error => rethrowConstraintError(error, RECORD_CONSTRAINTS));
`;
}

/** Returns the delete outline. @example renderDelete('schools') */
function renderDelete(table: string): string {
  return `// At the top of the service, map the constraints its writes translate.
const RECORD_CONSTRAINTS: ConstraintErrors = {
  dependents_record_id_fkey: {
    status: 409,
    message: 'Record cannot be deleted because other records reference it',
  },
};

// Physical deletion of a row with an id primary key. Foreign keys keep a record other rows still use;
// name each protecting constraint and what it means.
await deleteRecord({
  operation: 'deleteRecord',
  table: '${table}',
  userId: user.userId,
  id,
  notFound: 'Record not found',
  read: (trx, recordId) => getWritableRecordRows(trx, user, recordId),
}).catch(error => rethrowConstraintError(error, RECORD_CONSTRAINTS));
`;
}
