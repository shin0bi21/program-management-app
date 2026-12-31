import { sql } from '../../../../common/db/client.ts';
import { getAuditHistory } from '../../../../common/services/auditHistory.ts';

/** The audited columns a youth's profile shows, from any of the tables it is saved in. */
interface AuditedYouthRow {
  firstName?: string;
  lastName?: string;
  dateOfBirth?: string | null;
  schoolId?: string | null;
  phoneNumber?: string | null;
  type?: string;
  address?: string;
  contactId?: string;
  addressId?: string;
  active?: boolean;
}

/**
 * Lists the edits to a youth's name, birth date, school, contacts, and addresses, newest first.
 * @param youthId - Youth whose edits are listed; an unknown youth has none.
 * @example await getYouthAuditData(youthId) // [{ id, action, createdAt, createdBy, changes: [{ field: 'School', old: null, new: 'Central' }] }]
 */
export async function getYouthAuditData(youthId: string) {
  // 1. Load the names and values that the audited IDs stand for.
  const [schools, contacts, addresses] = await Promise.all([
    sql<{ id: string; name: string }[]>`SELECT id, name FROM schools`,
    sql<{ id: string; phoneNumber: string | null; type: string }[]>`
      SELECT contact.id, contact.phone_number, contact.type
      FROM contacts contact
      INNER JOIN user_has_contacts contact_link ON contact_link.contact_id = contact.id
      WHERE contact_link.user_id = ${youthId}
    `,
    sql<{ id: string; address: string }[]>`
      SELECT address.id, address.address
      FROM addresses address
      INNER JOIN user_has_addresses address_link ON address_link.address_id = address.id
      WHERE address_link.user_id = ${youthId}
    `,
  ]);

  // 2. List the edits to the rows that make up the profile.
  return getAuditHistory<AuditedYouthRow>({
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
    readFields: (table, row) => {
      switch (table) {
        case 'contacts':
          return { Contact: contactLabel(row) };
        case 'addresses':
          return { Address: row.address };
        case 'user_has_contacts': {
          const contact = contacts.find(({ id }) => id === row.contactId);
          return { Contact: row.active && contact ? contactLabel(contact) : null };
        }
        case 'user_has_addresses':
          return { Address: row.active ? addresses.find(({ id }) => id === row.addressId)?.address : null };
        default:
          return {
            'First name': row.firstName,
            'Last name': row.lastName,
            'Date of birth': row.dateOfBirth,
            School: row.schoolId && (schools.find(({ id }) => id === row.schoolId)?.name ?? 'Deleted school'),
          };
      }
    },
  });
}

/** Shows a contact as one value. @example contactLabel({ phoneNumber: '4165550100', type: 'parent' }) // '4165550100 (parent)' */
function contactLabel({ phoneNumber, type }: Pick<AuditedYouthRow, 'phoneNumber' | 'type'>) {
  return `${phoneNumber || 'No phone number'} (${type})`;
}
