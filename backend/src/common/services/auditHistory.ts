import { sql } from '../db/client.ts';
import type { AuditEdit } from '../contracts/audit.schemas.ts';

interface AuditHistoryOptions {
  recordTable: string;
  rows: ReturnType<typeof sql>;
  fields: ReturnType<typeof sql>;
}

/**
 * Lists a record's audit history, newest first, with who made each save and the fields it changed.
 * Saves that changed none of the shown fields are left out.
 * @param options.recordTable - Table whose new row marks the save that created the record.
 * @param options.rows - Query for the audited rows that make up the record: a `table_name`, and a `key` of
 * snake_case columns to match against each row's new values.
 * @param options.fields - `json_build_object` of labels and values, in display order. Read values from
 * `side.saved`, the audited row as `jsonb` before or after the save. A column the row doesn't have is null.
 * @example
 * await getAuditHistory({
 *   recordTable: 'schools',
 *   rows: sql`SELECT 'schools' AS table_name, jsonb_build_object('id', ${schoolId}::uuid) AS key`,
 *   fields: sql`json_build_object('Name', side.saved->>'name')`,
 * }) // [{ id, action: 'edited', createdAt, createdBy: 'Sam Lee', changes: [{ field: 'Name', old: 'East', new: 'West' }] }]
 */
export async function getAuditHistory({ recordTable, rows, fields }: AuditHistoryOptions): Promise<AuditEdit[]> {
  return sql<AuditEdit[]>`
    WITH record_rows AS (
      SELECT ARRAY_AGG(
        jsonb_build_array(jsonb_build_object('table', record_row.table_name, 'new', record_row.key))
      ) AS patterns
      FROM (${rows}) record_row
    )
    SELECT
      log.id,
      log.created_at,

      CASE WHEN save.created THEN 'created' ELSE 'edited' END AS action,
      COALESCE(NULLIF(CONCAT_WS(' ', author.first_name, author.last_name), ''), 'Unknown') AS created_by,
      save.changes
    FROM audit_log log
    LEFT JOIN users author ON author.id = log.created_by
    -- Compares each of the record's own rows in the save, field by field.
    CROSS JOIN LATERAL (
      SELECT
        BOOL_OR(entry.change->>'table' = ${recordTable} AND entry.change->'old' = 'null') AS created,
        json_agg(
          json_build_object('field', field.name, 'old', field.old_value, 'new', field.new_value)
          ORDER BY entry.position, field.position
        ) FILTER (WHERE field.old_value IS DISTINCT FROM field.new_value) AS changes
      FROM jsonb_array_elements(log.changes::jsonb) WITH ORDINALITY AS entry(change, position)
      CROSS JOIN LATERAL (
        SELECT
          shown.name,
          shown.position,
          MAX(shown.value) FILTER (WHERE side.name = 'old') AS old_value,
          MAX(shown.value) FILTER (WHERE side.name = 'new') AS new_value
        FROM (VALUES ('old', entry.change->'old'), ('new', entry.change->'new')) AS side(name, saved)
        CROSS JOIN LATERAL json_each_text(${fields}) WITH ORDINALITY AS shown(name, value, position)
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
