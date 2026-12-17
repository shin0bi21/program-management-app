import { sql } from '../db/client.ts';

type SqlFragment = ReturnType<typeof sql>;

/**
 * Looks up the display name of a stored reference ID inside SQL, so rows and searches share one label.
 * @param options - Canonical named choices.
 * @param id - SQL expression holding the stored ID.
 * @example sql`SELECT ${referenceLabel(TASK_STATUS_OPTIONS, sql`task.status`)} AS status_label` // 'Open' for 'open'
 */
export function referenceLabel(options: readonly { id: string; name: string }[], id: SqlFragment) {
  const labels = Object.fromEntries(
    options.map(option => [option.id, option.name]),
  );
  return sql`${sql.json(labels)}::jsonb ->> ${id}`;
}
