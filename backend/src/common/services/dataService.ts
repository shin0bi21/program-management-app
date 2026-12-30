import { sql, type TransactionSql } from '../db/client.ts';
import { InternalServerError, NotFoundError, rethrowConstraintError, type ConstraintErrors } from '../errors.ts';
import type { DataTable, DbInsert, DbUpdate } from '../types/db.ts';

/**
 * Runs an operation in a transaction tagged with the acting user and translates named constraint violations to 409.
 * Audit triggers enforce this flag, stamp creation columns, and record every row change on one audit row.
 * @example await transaction(userId, async trx => setRow(trx, 'schools', { name }), SCHOOL_CONSTRAINTS)
 */
export function transaction<T>(
  userId: string | null,
  operation: (trx: TransactionSql) => Promise<T>,
  constraints: ConstraintErrors = {},
): Promise<T> {
  return (sql.begin(async trx => {
    await trx`
      SELECT
        set_config('app.audit_user_id', ${userId ?? ''}, true),
        set_config('app.audit_writes', 'on', true)
    `;
    return operation(trx);
  }) as Promise<T>).catch(error => rethrowConstraintError(error, constraints));
}

/**
 * Inserts a new row (when `id` is omitted) or updates the given columns on an existing row (when `id` is set).
 * Table names and camelCase column keys are checked against the generated database schema.
 * Call `lockRow` first on updates so unknown or unreadable IDs fail with 404.
 * For create-only fields on a shared create/edit path, merge them at the caller when `id` is omitted.
 * @example const { id } = await setRow(trx, 'time_entries', input)
 */
export function setRow<T extends DataTable>(
  trx: TransactionSql,
  table: T,
  values: DbInsert<T>,
): Promise<{ id: string }>;
export function setRow<T extends DataTable>(
  trx: TransactionSql,
  table: T,
  values: DbUpdate<T>,
  id: string,
): Promise<{ id: string }>;
export function setRow<T extends DataTable>(
  trx: TransactionSql,
  table: T,
  values: DbInsert<T> | DbUpdate<T>,
  id?: string,
): Promise<{ id: string }>;
export async function setRow(
  trx: TransactionSql,
  table: string,
  values: Record<string, unknown>,
  id?: string,
): Promise<{ id: string }> {
  const rows = id !== undefined
    ? await trx<{ id: string }[]>`
      UPDATE ${trx(table)}
      SET ${trx(values)}
      WHERE id = ${id}
      RETURNING id
    `
    : await trx<{ id: string }[]>`
      INSERT INTO ${trx(table)}
      ${trx(values)}
      RETURNING id
    `;

  const [row] = rows;
  if (!row) throw new InternalServerError(`${table} write returned no record`);
  return row;
}

/**
 * Deletes a row by ID inside an active transaction. Call `lockRow` first to verify access and existence.
 * @example await deleteRow(trx, 'time_entries', id)
 */
export function deleteRow<T extends DataTable>(
  trx: TransactionSql,
  table: T,
  id: string,
): Promise<void>;
export async function deleteRow(
  trx: TransactionSql,
  table: string,
  id: string,
): Promise<void> {
  await trx`
    DELETE FROM ${trx(table)}
    WHERE id = ${id}
  `;
}

/**
 * Locks a target row (holding it until commit so concurrent writes serialize), then reads it; a row outside the read scope is 404.
 * @example const previous = await lockRow(trx, 'time_entries', id, () => read(id), 'Logged hours not found')
 */
export function lockRow<T extends DataTable, Row>(
  trx: TransactionSql,
  table: T,
  id: string,
  read: () => PromiseLike<Row[]>,
  notFound: string,
): Promise<Row>;
export async function lockRow<Row>(
  trx: TransactionSql,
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
 * Returns the row read back after a verified write, or throws 500 when none is returned.
 * @example return validateRow(await getHoursRows(user, trx`entry.id = ${row.id}`, trx), HOURS_TABLE)
 */
export function validateRow<Row>(rows: Row[], table: DataTable): Row {
  const [saved] = rows;
  if (!saved) throw new InternalServerError(`Saved ${table} record is unavailable`);
  return saved;
}
