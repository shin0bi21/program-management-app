import { sql } from '../../../../common/db/client.ts';
import { getAuditHistory } from '../../../../common/services/auditHistory.ts';
import type { SessionUser } from '../../../../common/types/auth.ts';

/**
 * Lists the saves to a youth's name, birth date, school, contacts, and addresses, newest first.
 * Older entries named their columns in camelCase, so those names are read too.
 * @param youthId - Youth whose history is listed; an unknown youth has none.
 * @param user - Signed-in administrator; anyone else is a 403.
 * @example await getYouthAuditData(youthId, user) // [{ id, action, createdAt, createdBy, changes: [{ table: 'Youth profile', field: 'School', old: null, new: 'Central' }] }]
 */
export function getYouthAuditData(youthId: string, user: SessionUser) {
  return getAuditHistory(user, {
    recordTable: 'youth_profiles',
    tables: [
      {
        table: 'users',
        label: 'User',
        keys: sql`SELECT jsonb_build_object('id', ${youthId}::uuid)`,
        fields: sql`json_build_object(
          'First name', COALESCE(side.saved->>'first_name', side.saved->>'firstName'),
          'Last name', COALESCE(side.saved->>'last_name', side.saved->>'lastName')
        )`,
      },
      {
        table: 'youth_profiles',
        label: 'Youth profile',
        // Some older entries saved the youth's ID as the profile's, and their name with it.
        keys: sql`
          SELECT jsonb_build_object('user_id', ${youthId}::uuid)
          UNION ALL
          SELECT jsonb_build_object('id', ${youthId}::uuid)
        `,
        fields: sql`json_build_object(
          'First name', side.saved->>'firstName',
          'Last name', side.saved->>'lastName',
          'Date of birth', COALESCE(side.saved->>'date_of_birth', side.saved->>'dateOfBirth'),
          'School', (
            SELECT COALESCE(school.name, 'Deleted school')
            FROM (SELECT COALESCE(side.saved->>'school_id', side.saved->>'schoolId')::uuid AS id) chosen
            LEFT JOIN schools school ON school.id = chosen.id
            WHERE chosen.id IS NOT NULL
          )
        )`,
      },
      {
        table: 'contacts',
        label: 'Contact',
        keys: sql`SELECT jsonb_build_object('id', contact_id) FROM user_has_contacts WHERE user_id = ${youthId}`,
        fields: sql`json_build_object(
          'Phone number', COALESCE(side.saved->>'phone_number', side.saved->>'phoneNumber'),
          'Relationship', INITCAP(side.saved->>'type')
        )`,
      },
      {
        // Removing a contact only turns its link off.
        table: 'user_has_contacts',
        label: 'Contact',
        keys: sql`SELECT jsonb_build_object('user_id', ${youthId}::uuid, 'active', false)`,
        fields: sql`(
          SELECT json_build_object(
            'Phone number', MAX(contact.phone_number),
            'Relationship', INITCAP(MAX(contact.type::text))
          )
          FROM contacts contact
          WHERE contact.id = (side.saved->>'contact_id')::uuid AND (side.saved->>'active')::boolean
        )`,
      },
      {
        table: 'addresses',
        label: 'Address',
        keys: sql`SELECT jsonb_build_object('id', address_id) FROM user_has_addresses WHERE user_id = ${youthId}`,
        fields: sql`json_build_object('Address', side.saved->>'address')`,
      },
      {
        // Removing an address only turns its link off.
        table: 'user_has_addresses',
        label: 'Address',
        keys: sql`SELECT jsonb_build_object('user_id', ${youthId}::uuid, 'active', false)`,
        fields: sql`json_build_object('Address', (
          SELECT address.address
          FROM addresses address
          WHERE address.id = (side.saved->>'address_id')::uuid AND (side.saved->>'active')::boolean
        ))`,
      },
    ],
  });
}
