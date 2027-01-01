import { sql } from '../db/client.ts';
import type { AuditEdit } from '../contracts/audit.schemas.ts';
import { ForbiddenError } from '../errors.ts';
import type { SessionUser } from '../types/auth.ts';
import type { DB } from '../types/database.ts';

type SqlFragment = ReturnType<typeof sql>;

interface AuditedTable {
  table: keyof DB;
  label: string;
  keys: SqlFragment;
  fields: SqlFragment;
}

interface AuditHistoryOptions {
  recordTable: keyof DB;
  tables: AuditedTable[];
}

/**
 * Lists a record's audit history, newest first, with who made each save and the fields it changed.
 * Saves that changed none of the shown fields are left out. Only administrators can read it; anyone else is a 403.
 * @param user - Signed-in user asking for the history.
 * @param options.recordTable - Table whose new row marks the save that created the record.
 * @param options.tables - Each table the record is saved in, in display order, with the `label` users see.
 * `keys` selects one `jsonb_build_object` of snake_case columns for each of the record's rows. `fields` is a
 * `json_build_object` of labels and values, read from `side.saved`: the row as `jsonb` before or after the save.
 * @example
 * await getAuditHistory(user, {
 *   recordTable: 'schools',
 *   tables: [{
 *     table: 'schools',
 *     label: 'School',
 *     keys: sql`SELECT jsonb_build_object('id', ${schoolId}::uuid)`,
 *     fields: sql`json_build_object('Name', side.saved->>'name')`,
 *   }],
 * }) // [{ id, action: 'edit', createdAt, createdBy: 'Sam Lee', changes: [{ table: 'School', field: 'Name', old: 'East', new: 'West' }] }]
 */
export async function getAuditHistory(user: SessionUser, { recordTable, tables }: AuditHistoryOptions): Promise<AuditEdit[]> {
  if (user.role !== 'admin') throw new ForbiddenError('Only administrators can view audit history');

  // 1. Combine the tables: which entries belong to the record, and how each one is ordered, named, and shown.
  let recordRows = sql`SELECT NULL::text AS table_name, NULL::jsonb AS key WHERE FALSE`;
  let tableOrder = sql``;
  let tableLabels = sql``;
  let tableFields = sql``;
  for (const [index, { table, label, keys, fields }] of tables.entries()) {
    recordRows = sql`${recordRows} UNION ALL SELECT ${table}::text, table_row.key FROM (${keys}) AS table_row(key)`;
    tableOrder = sql`${tableOrder} WHEN ${table} THEN ${index}::int`;
    tableLabels = sql`${tableLabels} WHEN ${table} THEN ${label}`;
    tableFields = sql`${tableFields} WHEN ${table} THEN ${fields}`;
  }

  // 2. Compare the record's entries in each save.
  return sql<AuditEdit[]>`
    WITH record_rows AS (
      SELECT ARRAY_AGG(
        jsonb_build_array(jsonb_build_object('table', record_row.table_name, 'new', record_row.key))
      ) AS patterns
      FROM (${recordRows}) record_row
    )
    SELECT
      log.id,
      log.created_at,

      CASE WHEN save.created THEN 'create' ELSE 'edit' END AS action,
      COALESCE(NULLIF(CONCAT_WS(' ', author.first_name, author.last_name), ''), 'Unknown') AS created_by,
      save.changes
    FROM audit_log log
    LEFT JOIN users author ON author.id = log.created_by
    -- Compares each of the record's own rows in the save, field by field.
    CROSS JOIN LATERAL (
      SELECT
        BOOL_OR(entry.change->>'table' = ${recordTable} AND entry.change->'old' = 'null') AS created,
        json_agg(
          json_build_object(
            'table', CASE entry.change->>'table' ${tableLabels} END,
            'field', field.name,
            'old', field.old_value,
            'new', field.new_value
          )
          ORDER BY
            CASE entry.change->>'table' ${tableOrder} END,
            entry.position,
            field.position
        ) FILTER (WHERE field.old_value IS DISTINCT FROM field.new_value) AS changes
      FROM jsonb_array_elements(log.changes::jsonb) WITH ORDINALITY AS entry(change, position)
      CROSS JOIN LATERAL (
        SELECT
          shown.name,
          shown.position,
          MAX(shown.value) FILTER (WHERE side.name = 'old') AS old_value,
          MAX(shown.value) FILTER (WHERE side.name = 'new') AS new_value
        FROM (VALUES ('old', entry.change->'old'), ('new', entry.change->'new')) AS side(name, saved)
        CROSS JOIN LATERAL json_each_text(
          CASE entry.change->>'table' ${tableFields} END
        ) WITH ORDINALITY AS shown(name, value, position)
        GROUP BY shown.name, shown.position
      ) field
      WHERE jsonb_build_array(entry.change) @> ANY ((SELECT patterns FROM record_rows)::jsonb[])
    ) save
    -- The jsonb cast lets this use the audit log's index.
    WHERE log.changes::jsonb @> ANY ((SELECT patterns FROM record_rows)::jsonb[])
      AND save.changes IS NOT NULL
    ORDER BY log.created_at DESC, log.id
  `;
}
