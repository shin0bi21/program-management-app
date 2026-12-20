// Service outlines printed by the backend mutation scaffold.
export const mutationPresets = new Map<string, (table: string) => string>([
  ['save', renderSave],
  ['update', renderUpdate],
  ['delete', renderDelete],
]);

/** Returns the save outline. @example renderSave('schools') */
function renderSave(table: string): string {
  return `// At the top of the service, give each constraint its writes can violate a 409 message.
const RECORD_CONSTRAINTS: ConstraintErrors = {
  ${table}_name_key: 'A record with this name already exists',
};

// Full save: create without an id, replace with one. saveData locks and reads the previous row,
// runs the write, and returns the saved record from read; the audit triggers record the change.
return saveData({
  table: '${table}',
  userId: user.userId,
  id,
  notFound: 'Record not found',
  constraints: RECORD_CONSTRAINTS,
  // The feature's row query, filtered to the target and the user's write scope.
  read: (trx, recordId) => getRecordRows(trx\`record.id = \${recordId}\`, trx),
  write: trx => upsertRecord(trx, '${table}', { name: input.name }, { id }),
});
`;
}

/** Returns the update outline. @example renderUpdate('schools') */
function renderUpdate(table: string): string {
  return `// Existing-only command, such as a lifecycle transition. A required id gives write the locked previous row.
return saveData({
  table: '${table}',
  userId: user.userId,
  id,
  notFound: 'Record not found',
  read: (trx, recordId) => getRecordRows(trx\`record.id = \${recordId}\`, trx),
  write: (trx, previous) => {
    // Check the transition against the saved state, then change only the command's fields.
    if (previous.status === 'closed') throw new ConflictError('Closed records cannot change status');
    return trx<{ id: string }[]>\`
      UPDATE ${table}
      SET status = \${input.status}
      WHERE id = \${id}
      RETURNING id
    \`;
  },
});
`;
}

/** Returns the delete outline. @example renderDelete('schools') */
function renderDelete(table: string): string {
  return `// At the top of the service, give each foreign key that keeps the record a 409 message.
const RECORD_CONSTRAINTS: ConstraintErrors = {
  dependents_record_id_fkey: 'Record cannot be deleted because other records reference it',
};

// Deletes the row outright, not a soft removal; deleteData locks and reads it first.
await deleteData({
  table: '${table}',
  userId: user.userId,
  id,
  notFound: 'Record not found',
  constraints: RECORD_CONSTRAINTS,
  read: (trx, recordId) => getRecordRows(trx\`record.id = \${recordId}\`, trx),
});
`;
}
