import { asTransactionSql, sql } from '../db/client.ts';
import { InternalServerError, NotFoundError } from '../errors.ts';

/**
 * Runs one write operation in its own transaction, tagged with its user and operation name.
 * Audit triggers on every data table fill creation columns and record each row change,
 * in order, on one audit row; they reject writes made outside this function.
 * @param userId - Acting user; null for writes with no signed-in user, such as public intake.
 * @param operation - Business operation name recorded on the audit row, usually the service function name.
 * @param work - The operation's reads and writes, using the transaction it receives.
 * @example await transaction(user.userId, 'setProgramRoster', async trx => { ... })
 */
export function transaction<T>(userId: string | null, operation: string, work: (trx: typeof sql) => Promise<T>): Promise<T> {
  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    await trx`
      SELECT
        set_config('app.audit_user_id', ${userId ?? ''}, true),
        set_config('app.audit_operation', ${operation}, true)
    `;
    return work(trx);
  }) as Promise<T>;
}

/**
 * Creates or replaces one record and returns its canonical saved row.
 * An `id` the user cannot read is a not-found error, never a new record.
 * @param options.operation - Business operation name recorded on the audit row, usually the service function name.
 * @param options.table - Table with an `id` primary key.
 * @param options.userId - Acting user.
 * @param options.id - Existing record to replace; omit to create.
 * @param options.notFound - Error message when the target is missing or outside the user's write scope.
 * @param options.read - Canonical row by ID, scoped to what the user may write.
 * @param options.write - Validates and writes the record, returning its ID, for example with `upsertRecord`.
 * @example await saveRecord({ operation: 'setSchool', table: 'schools', userId, id, notFound: 'School not found', read: getSchoolRows, write: trx => upsertRecord(trx, 'schools', { name }, { id }) })
 */
export function saveRecord<Row extends { id: string }>(options: {
  operation: string;
  table: string;
  userId: string;
  id?: string;
  notFound: string;
  read: (trx: typeof sql, id: string) => PromiseLike<Row[]>;
  write: (trx: typeof sql, previous: Row | undefined) => PromiseLike<{ id: string }[]>;
}): Promise<Row> {
  const { operation, table, userId, id, notFound, read, write } = options;

  return transaction(userId, operation, async trx => {
    // 1. Read the existing record, rejecting an unknown or unwritable target.
    const [previous] = id ? await read(trx, id) : [];
    if (id && !previous) throw new NotFoundError(notFound);

    // 2. Write the record and return its canonical saved row.
    const [written] = await write(trx, previous);
    if (!written) throw new InternalServerError(`${table} save returned no record`);
    const [saved] = await read(trx, written.id);
    if (!saved) throw new InternalServerError(`Saved ${table} record is unavailable`);
    return saved;
  });
}

/**
 * Changes one existing record through `saveRecord`; `write` always receives the previous row.
 * Use for focused commands such as status changes, soft removal, and lifecycle transitions.
 * @param options - The `saveRecord` options with a required `id`.
 * @example await updateRecord({ operation: 'updateTaskState', table: 'tasks', userId, id, notFound: 'Task not found', read: getTaskRows, write: (trx, previous) => completeTask(trx, previous) })
 */
export function updateRecord<Row extends { id: string }>(options: {
  operation: string;
  table: string;
  userId: string;
  id: string;
  notFound: string;
  read: (trx: typeof sql, id: string) => PromiseLike<Row[]>;
  write: (trx: typeof sql, previous: Row) => PromiseLike<{ id: string }[]>;
}): Promise<Row> {
  // saveRecord rejects a missing target before write runs, so previous is always set here.
  return saveRecord({ ...options, write: (trx, previous) => options.write(trx, previous as Row) });
}

/**
 * Deletes one record after its removal check and returns its last saved row.
 * @param options - The `saveRecord` target options with a required `id`.
 * @param options.assertRemovable - Rejects removal, for example while other records reference it.
 * @example await deleteRecord({ operation: 'deleteSchool', table: 'schools', userId, id, notFound: 'School not found', read: getSchoolRows })
 */
export function deleteRecord<Row extends { id: string }>(options: {
  operation: string;
  table: string;
  userId: string;
  id: string;
  notFound: string;
  read: (trx: typeof sql, id: string) => PromiseLike<Row[]>;
  assertRemovable?: (trx: typeof sql, previous: Row) => Promise<void>;
}): Promise<Row> {
  const { operation, table, userId, id, notFound, read, assertRemovable } = options;

  return transaction(userId, operation, async trx => {
    // 1. Read the record and check that it can be removed.
    const [previous] = await read(trx, id);
    if (!previous) throw new NotFoundError(notFound);
    await assertRemovable?.(trx, previous);

    // 2. Delete the record.
    await trx`DELETE FROM ${trx(table)} WHERE id = ${previous.id}`;
    return previous;
  });
}

/**
 * Writes one record with a single upsert and returns its ID; the audit triggers fill creation columns.
 * Call it after reading the previous row, so an unknown `id` has already been rejected.
 * @param trx - Transaction that owns the save.
 * @param table - Table with an `id` primary key.
 * @param values - Editable fields written on insert and on update.
 * @param options.id - Existing record to replace; omit to let the database generate a new ID.
 * @param options.createOnly - Fields written only when the record is created, such as an initial lifecycle state.
 * @example const [written] = await upsertRecord(trx, 'tasks', values, { id, createOnly: { state: 'open' } });
 */
export function upsertRecord(
  trx: typeof sql,
  table: string,
  values: Record<string, unknown>,
  { id, createOnly = {} }: { id?: string; createOnly?: Record<string, unknown> } = {},
) {
  return trx<{ id: string }[]>`
    INSERT INTO ${trx(table)} ${trx({ ...(id ? { id } : {}), ...createOnly, ...values })}
    ON CONFLICT (id) DO UPDATE
    SET ${trx(values)}
    RETURNING id
  `;
}
