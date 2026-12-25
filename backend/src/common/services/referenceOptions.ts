import type { PendingQuery, Row } from 'postgres';
import { sql } from '../db/client.ts';

/**
 * Looks up the display name of a stored or derived reference ID inside SQL.
 * @param options - Canonical named choices.
 * @param id - SQL expression producing the reference ID.
 * @example sql`SELECT ${referenceLabel(TASK_STATUS_OPTIONS, sql`task.status`)} AS status_label` // 'Open' for 'open'
 */
export function referenceLabel(options: readonly { id: string; name: string }[], id: PendingQuery<Row[]>) {
  const labels = Object.fromEntries(
    options.map(option => [option.id, option.name]),
  );
  return sql`${sql.json(labels)}::jsonb ->> (${id})::text`;
}
