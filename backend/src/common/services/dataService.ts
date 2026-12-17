import { asTransactionSql, sql } from '../db/client.ts';
import { InternalServerError, NotFoundError, rethrowConstraintError, type ConstraintErrors } from '../errors.ts';

/** The record a `saveData` or `deleteData` operation changes, and how the service reads it. */
interface DataTarget<Row> {
  /** Table holding the target row, keyed by `id`. */
  table: string;
  /** Acting user; null when no one is signed in, such as a lead sent from the public form. */
  userId: string | null;
  /** Error message when the target is missing or outside the user's write scope. */
  notFound: string;
  /** The service's 409 message for each named constraint the write can violate. */
  constraints?: ConstraintErrors;
  /** Replaces the default row lock, for writes that must lock other rows first, such as a session's program. */
  lock?: (trx: typeof sql, id: string) => PromiseLike<unknown>;
  /** Reads the record by ID as the service returns it, limited to what the user may write. */
  read: (trx: typeof sql, id: string) => PromiseLike<Row[]>;
}

/**
 * Runs one write operation in its own transaction, tagged with its acting user.
 * Audit triggers on every data table fill creation columns and record each row change,
 * in order, on one audit row; they reject writes made outside this function.
 * Business writes go through `saveData` and `deleteData`, which call this.
 * @param userId - Acting user; null when no one is signed in, such as a lead sent from the public form.
 * @param work - The operation's reads and writes, using the transaction it receives.
 * @example await transaction(credential.userId, trx => trx`UPDATE user_credentials SET last_login = NOW() WHERE user_id = ${credential.userId}`)
 */
export function transaction<T>(userId: string | null, work: (trx: typeof sql) => Promise<T>): Promise<T> {
  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    await trx`
      SELECT
        set_config('app.audit_user_id', ${userId ?? ''}, true),
        set_config('app.audit_writes', 'on', true)
    `;
    return work(trx);
  }) as Promise<T>;
}

/**
 * Creates or changes one record, including its rows in other tables, and returns the saved record from `read`.
 * With an `id`, the target row is locked and read before `write` runs; an `id` the user cannot write is a
 * not-found error, never a new record.
 * @param options.id - Existing record to change, or undefined to create. A string `id` gives `write` the previous row.
 * @param options.write - The service's checks, then its writes; returns the record's ID, for example from `upsertRecord`.
 * @example await saveData({ table: 'schools', userId, id, notFound: 'School not found', read: getSchoolRows, write: trx => upsertRecord(trx, 'schools', { name }, { id }) })
 */
export function saveData<Row extends { id: string }, Id extends string | undefined>(options: DataTarget<Row> & {
  id: Id;
  write: (trx: typeof sql, previous: Id extends string ? Row : Row | undefined) => PromiseLike<{ id: string }[]>;
}): Promise<Row> {
  const { table, userId, id, read, write, constraints = {} } = options;

  return transaction(userId, async trx => {
    // 1. Lock and read the existing record.
    const previous = id === undefined ? undefined : await readTarget(trx, options, id);

    // 2. Write the record and read it back.
    // Safe cast: with a string id, readTarget returns the row or throws, so previous is always set.
    const [written] = await write(trx, previous as Id extends string ? Row : Row | undefined);
    if (!written) throw new InternalServerError(`${table} save returned no record`);
    const [saved] = await read(trx, written.id);
    if (!saved) throw new InternalServerError(`Saved ${table} record is unavailable`);
    return saved;
  }).catch(error => rethrowConstraintError(error, constraints));
}

/**
 * Deletes one record after locking and reading it, and returns its last saved row.
 * Foreign keys reject the deletion while other records reference it; name those constraints in `constraints`.
 * @param options.id - Record to delete.
 * @param options.write - The service's checks, then the deletion; omit it to delete just the target row.
 * @example await deleteData({ table: 'schools', userId, id, notFound: 'School not found', read: getSchoolRows })
 */
export function deleteData<Row extends { id: string }>(options: DataTarget<Row> & {
  id: string;
  write?: (trx: typeof sql, previous: Row) => PromiseLike<unknown>;
}): Promise<Row> {
  const { table, userId, id, write, constraints = {} } = options;

  return transaction(userId, async trx => {
    // 1. Lock and read the record.
    const previous = await readTarget(trx, options, id);

    // 2. Delete it.
    if (write) await write(trx, previous);
    else await trx`DELETE FROM ${trx(table)} WHERE id = ${id}`;
    return previous;
  }).catch(error => rethrowConstraintError(error, constraints));
}

/**
 * Writes one record with a single upsert and returns its ID; the audit triggers fill creation columns.
 * Call it inside `saveData`'s write, so an unknown `id` has already been rejected.
 * @param trx - Transaction that owns the save.
 * @param table - Table with an `id` primary key.
 * @param values - Editable fields written on insert and on update.
 * @param options.id - Existing record to replace; omit to let the database generate a new ID.
 * @param options.createOnly - Fields written only when the record is created, such as an initial lifecycle state.
 * @example const [written] = await upsertRecord(trx, 'tasks', values, { id, createOnly: { status: 'open' } });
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

/**
 * Locks the target, then reads it; a missing or unwritable target is a not-found error.
 * The default lock holds the target row until the transaction ends, so concurrent writes to it wait.
 * @example const previous = await readTarget(trx, { table: 'schools', notFound: 'School not found', read: getSchoolRows }, id)
 */
async function readTarget<Row>(
  trx: typeof sql,
  { table, notFound, lock, read }: Pick<DataTarget<Row>, 'table' | 'notFound' | 'lock' | 'read'>,
  id: string,
): Promise<Row> {
  // 1. Lock the target row, or run the service's own lock.
  if (lock) await lock(trx, id);
  else await trx`SELECT id FROM ${trx(table)} WHERE id = ${id} FOR UPDATE`;

  // 2. Read the record, limited to what the user may write.
  const [previous] = await read(trx, id);
  if (!previous) throw new NotFoundError(notFound);
  return previous;
}
