import { asTransactionSql, sql } from '../db/client.ts';
import { InternalServerError, NotFoundError, rethrowConstraintError, type ConstraintErrors } from '../errors.ts';

/**
 * Runs an operation in a transaction tagged with the acting user and translates named constraint violations to 409.
 * Audit triggers enforce this flag, stamp creation columns, and record every row change on one audit row.
 * @example await transaction(userId, async trx => write(trx, 'schools', { name }), SCHOOL_CONSTRAINTS)
 */
export function transaction<T>(
  userId: string | null,
  operation: (trx: typeof sql) => Promise<T>,
  constraints: ConstraintErrors = {},
): Promise<T> {
  return (sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    await trx`
      SELECT
        set_config('app.audit_user_id', ${userId ?? ''}, true),
        set_config('app.audit_writes', 'on', true)
    `;
    return operation(trx);
  }) as Promise<T>).catch(error => rethrowConstraintError(error, constraints));
}

/**
 * Locks a target row (holding it until commit so concurrent writes serialize), then reads it within write scope.
 * @example const previous = await lockRow(trx, 'time_entries', id, () => read(id), 'Logged hours not found')
 */
export async function lockRow<Row>(
  trx: typeof sql,
  table: string,
  id: string,
  read: () => PromiseLike<Row[]>,
  notFound: string,
): Promise<Row> {
  await trx`
    SELECT id
    FROM ${trx(table)}
    WHERE id = ${id}
    FOR UPDATE
  `;

  const [row] = await read();
  if (!row) throw new NotFoundError(notFound);
  return row;
}

/**
 * Inserts a new row (when `id` is omitted) or updates defined columns on an existing row (when `id` is set).
 * Call `lockRow` first on updates so unknown or unwritable IDs fail with 404.
 * For create-only fields on a shared create/edit path, merge them at the caller when `id` is omitted.
 * @example const { id } = await write(trx, 'time_entries', input)
 */
export async function write(
  trx: typeof sql,
  table: string,
  values: Record<string, unknown>,
  id?: string,
): Promise<{ id: string }> {
  let rows: { id: string }[];

  if (id !== undefined) {
    // Drop undefined patch fields so postgres.js doesn't reject them; skip SQL if nothing remains.
    const updates: Record<string, unknown> = {};
    let hasUpdates = false;
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined) {
        updates[key] = value;
        hasUpdates = true;
      }
    }

    if (!hasUpdates) return { id };

    rows = await trx<{ id: string }[]>`
      UPDATE ${trx(table)}
      SET ${trx(updates)}
      WHERE id = ${id}
      RETURNING id
    `;
  } else {
    rows = await trx<{ id: string }[]>`
      INSERT INTO ${trx(table)}
      ${trx(values)}
      RETURNING id
    `;
  }

  const [written] = rows;
  if (!written) throw new InternalServerError(`${table} write returned no record`);
  return written;
}

/**
 * Deletes a row by ID inside an active transaction. Call `lockRow` first to verify access and existence.
 * @example await deleteRow(trx, 'time_entries', id)
 */
export async function deleteRow(trx: typeof sql, table: string, id: string): Promise<void> {
  await trx`
    DELETE FROM ${trx(table)}
    WHERE id = ${id}
  `;
}
