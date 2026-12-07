import type { sql } from '../db/client.ts';

interface UpsertRecordOptions {
  /** Existing record to replace; omit to let the database generate a new ID. */
  id?: string;
  /** User recorded as creator on insert and updater on every save. */
  userId: string;
  /** Fields written only when the record is created, such as an initial lifecycle state. */
  createOnly?: Record<string, unknown>;
}

/**
 * Writes one record and its audit metadata with a single upsert, returning its ID.
 * Business fields belong in `values`; audit columns come from `createRowAudit` and `updateRowAudit`.
 * Call it after locking the previous row, so an unknown `id` has already been rejected.
 * @param trx - Transaction that owns the save.
 * @param table - Table with an `id` primary key and base audit columns.
 * @param values - Editable fields written on insert and on update.
 * @param options - Existing ID, acting user, and create-only fields.
 * @example const [written] = await upsertRecord(trx, 'tasks', values, { id, userId: user.userId, createOnly: { state: 'open' } });
 */
export function upsertRecord(
  trx: typeof sql,
  table: string,
  values: Record<string, unknown>,
  { id, userId, createOnly = {} }: UpsertRecordOptions,
) {
  return trx<{ id: string }[]>`
    INSERT INTO ${trx(table)} ${trx({ ...(id ? { id } : {}), ...createOnly, ...values, ...createRowAudit(userId) })}
    ON CONFLICT (id) DO UPDATE
    SET ${trx(values)}, ${updateRowAudit(trx, userId)}
    RETURNING id
  `;
}

/**
 * Audit columns for a new row: the acting user is both creator and latest editor.
 * Spread into the inserted object; `created_at` and `updated_at` come from column defaults.
 * @param userId - User performing the insert.
 * @example trx`INSERT INTO schools ${trx({ name, ...createRowAudit(user.userId) })}`
 */
export function createRowAudit(userId: string) {
  return { createdBy: userId, updatedBy: userId };
}

/**
 * SET fragment marking a row as changed now by the acting user.
 * @param trx - Connection or transaction that runs the update.
 * @param userId - User performing the update.
 * @example trx`UPDATE schools SET name = ${name}, ${updateRowAudit(trx, user.userId)} WHERE id = ${id}`
 */
export function updateRowAudit(trx: typeof sql, userId: string) {
  return trx`updated_at = NOW(), updated_by = ${userId}`;
}
