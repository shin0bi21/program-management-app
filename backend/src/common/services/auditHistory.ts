import { sql } from '../db/client.ts';
import type { AuditEdit } from '../contracts/audit.schemas.ts';

interface AuditedSave<Row> extends Omit<AuditEdit, 'action' | 'changes'> {
  changes: { table: string; old: Row | null; new: Row | null }[];
}

interface AuditHistoryOptions<Row> {
  recordTable: string;
  rows: ReturnType<typeof sql>;
  readFields: (table: string, row: Row) => Record<string, string | null | undefined>;
}

/**
 * Lists a record's audit history, newest first, with who made each save and the fields it changed.
 * Saves that changed none of the shown fields are left out.
 * @param options.recordTable - Table whose new row marks the save that created the record.
 * @param options.rows - Query for the audited rows that make up the record: a `table_name`, and a `key` of
 * snake_case columns to match against each row's new values.
 * @param options.readFields - Turns one audited row into labelled values. Fields it leaves out aren't shown.
 * @example
 * await getAuditHistory<{ name: string }>({
 *   recordTable: 'schools',
 *   rows: sql`SELECT 'schools' AS table_name, jsonb_build_object('id', ${schoolId}::uuid) AS key`,
 *   readFields: (_table, school) => ({ Name: school.name }),
 * }) // [{ id, action: 'edited', createdAt, createdBy: 'Sam Lee', changes: [{ field: 'Name', old: 'East', new: 'West' }] }]
 */
export async function getAuditHistory<Row>({ recordTable, rows, readFields }: AuditHistoryOptions<Row>): Promise<AuditEdit[]> {
  // 1. Load the saves that touched the record, with only its own rows. The `jsonb` cast uses the audit log's index.
  const saves = await sql<AuditedSave<Row>[]>`
    WITH record_rows AS (
      SELECT ARRAY_AGG(
        jsonb_build_array(jsonb_build_object('table', record_row.table_name, 'new', record_row.key))
      ) AS patterns
      FROM (${rows}) record_row
    )
    SELECT
      log.id,
      log.created_at,

      COALESCE(NULLIF(CONCAT_WS(' ', author.first_name, author.last_name), ''), 'Unknown') AS created_by,
      (
        SELECT json_agg(change.entry ORDER BY change.position)
        FROM jsonb_array_elements(log.changes::jsonb) WITH ORDINALITY AS change(entry, position)
        WHERE jsonb_build_array(change.entry) @> ANY ((SELECT patterns FROM record_rows)::jsonb[])
      ) AS changes
    FROM audit_log log
    LEFT JOIN users author ON author.id = log.created_by
    WHERE log.changes::jsonb @> ANY ((SELECT patterns FROM record_rows)::jsonb[])
    ORDER BY log.created_at DESC, log.id
  `;

  // 2. Keep the fields that differ, leaving out saves that changed none of the shown fields.
  return saves
    .map((save): AuditEdit => ({
      ...save,
      action: save.changes.some(change => change.table === recordTable && !change.old) ? 'created' : 'edited',
      changes: save.changes.flatMap(change => {
        const before = change.old ? readFields(change.table, change.old) : {};
        const after = change.new ? readFields(change.table, change.new) : {};
        return Object.keys({ ...before, ...after })
          .map(field => ({ field, old: before[field] ?? null, new: after[field] ?? null }))
          .filter(value => value.old !== value.new);
      }),
    }))
    .filter(save => save.changes.length > 0);
}
