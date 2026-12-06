import type { sql } from '../../db/client';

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
 * Business fields belong in `values`; this helper owns `created_by`, `updated_by`, and `updated_at`.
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
  const updated = { ...values, updatedBy: userId };
  return trx<{ id: string }[]>`
    INSERT INTO ${trx(table)} ${trx({ ...(id ? { id } : {}), ...createOnly, ...updated, createdBy: userId })}
    ON CONFLICT (id) DO UPDATE
    SET ${trx(updated)}, updated_at = NOW()
    RETURNING id
  `;
}
