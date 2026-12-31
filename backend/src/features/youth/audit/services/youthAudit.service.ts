import { sql } from '../../../../common/db/client.ts';
import { getAuditHistory } from '../../../../common/services/auditHistory.ts';

/**
 * Lists the saves to a youth's name, birth date, school, contacts, and addresses, newest first.
 * Older entries named their columns in camelCase, so those names are read too.
 * @param youthId - Youth whose history is listed; an unknown youth has none.
 * @example await getYouthAuditData(youthId) // [{ id, action, createdAt, createdBy, changes: [{ field: 'School', old: null, new: 'Central' }] }]
 */
export function getYouthAuditData(youthId: string) {
  return getAuditHistory({
    recordTable: 'youth_profiles',
    rows: sql`
      SELECT 'users' AS table_name, jsonb_build_object('id', ${youthId}::uuid) AS key
      UNION ALL
      SELECT 'youth_profiles', jsonb_build_object('user_id', ${youthId}::uuid)
      UNION ALL
      -- Older entries saved the youth's ID as the profile's.
      SELECT 'youth_profiles', jsonb_build_object('id', ${youthId}::uuid)
      UNION ALL
      SELECT 'contacts', jsonb_build_object('id', contact_id) FROM user_has_contacts WHERE user_id = ${youthId}
      UNION ALL
      SELECT 'addresses', jsonb_build_object('id', address_id) FROM user_has_addresses WHERE user_id = ${youthId}
      UNION ALL
      -- Removing a contact or address only turns its link off.
      SELECT 'user_has_contacts', jsonb_build_object('user_id', ${youthId}::uuid, 'active', false)
      UNION ALL
      SELECT 'user_has_addresses', jsonb_build_object('user_id', ${youthId}::uuid, 'active', false)
    `,
    fields: sql`json_build_object(
      'First name', COALESCE(side.saved->>'first_name', side.saved->>'firstName'),
      'Last name', COALESCE(side.saved->>'last_name', side.saved->>'lastName'),
      'Date of birth', COALESCE(side.saved->>'date_of_birth', side.saved->>'dateOfBirth'),
      'School', (
        SELECT COALESCE(school.name, 'Deleted school')
        FROM (SELECT COALESCE(side.saved->>'school_id', side.saved->>'schoolId')::uuid AS id) chosen
        LEFT JOIN schools school ON school.id = chosen.id
        WHERE chosen.id IS NOT NULL
      ),
      -- A contact or address row holds its own value. A link points to one, and shows it only while it is on.
      'Contact', COALESCE(
        COALESCE(side.saved->>'phone_number', side.saved->>'phoneNumber', 'No phone number') || ' (' || (side.saved->>'type') || ')',
        (
          SELECT COALESCE(contact.phone_number, 'No phone number') || ' (' || contact.type || ')'
          FROM contacts contact
          WHERE contact.id = (side.saved->>'contact_id')::uuid AND (side.saved->>'active')::boolean
        )
      ),
      'Address', COALESCE(
        side.saved->>'address',
        (
          SELECT address.address
          FROM addresses address
          WHERE address.id = (side.saved->>'address_id')::uuid AND (side.saved->>'active')::boolean
        )
      )
    )`,
  });
}
