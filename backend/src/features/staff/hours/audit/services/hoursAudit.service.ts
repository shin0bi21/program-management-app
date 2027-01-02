import { sql } from '../../../../../common/db/client.ts';
import { getAuditHistory } from '../../../../../common/services/auditHistory.ts';

/**
 * Lists the saves to an hours entry, newest first.
 * Older entries named their columns in camelCase, and called the category a task, so those names are read too.
 * @param hoursId - Entry whose history is listed; an unknown entry has none.
 * @example await getHoursAuditData(hoursId) // [{ id, action, createdAt, createdBy, changes: [{ table: 'Hours', field: 'Hours', old: '2', new: '3.5' }] }]
 */
export function getHoursAuditData(hoursId: string) {
  return getAuditHistory({
    recordTable: 'hours',
    tables: [{
      table: 'hours',
      label: 'Hours',
      keys: sql`SELECT jsonb_build_object('id', ${hoursId}::uuid)`,
      fields: sql`json_build_object(
        'Staff', (
          SELECT COALESCE(staff.first_name || ' ' || staff.last_name, 'Deleted staff')
          FROM (SELECT COALESCE(side.saved->>'staff_id', side.saved->>'staffId')::uuid AS id) chosen
          LEFT JOIN users staff ON staff.id = chosen.id
          WHERE chosen.id IS NOT NULL
        ),
        'Date', COALESCE(side.saved->>'date', side.saved->>'workDate'),
        'Program', (
          SELECT COALESCE(program.title, 'Deleted program')
          FROM (SELECT COALESCE(side.saved->>'program_id', side.saved->>'programId')::uuid AS id) chosen
          LEFT JOIN programs program ON program.id = chosen.id
          WHERE chosen.id IS NOT NULL
        ),
        'Category', (
          SELECT COALESCE(category.name, INITCAP(REPLACE(chosen.id, '_', ' ')))
          FROM (SELECT COALESCE(side.saved->>'category', side.saved->>'task') AS id) chosen
          LEFT JOIN program_categories category ON category.id = chosen.id
        ),
        'Hours', TRIM_SCALE((side.saved->>'hours')::numeric),
        'Note', side.saved->>'note'
      )`,
    }],
  });
}
