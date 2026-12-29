import { sql } from '../db.ts';

export { createTestSession } from './authFixtures.ts';

/**
 * Deletes a youth user and their associated notes, addresses, and contacts.
 * Enrollments and profile notes block the profile's deletion, so they go first.
 * @example await deleteTestYouth(youthId)
 */
export async function deleteTestYouth(userId: string): Promise<void> {
  await sql`DELETE FROM program_enrollments WHERE youth_id = ${userId}`;
  await sql`DELETE FROM youth_profile_notes WHERE youth_id = ${userId}`;

  const addressIds = await sql<{ id: string }[]>`
    SELECT a.id FROM addresses a
    INNER JOIN user_has_addresses uha ON uha.address_id = a.id
    WHERE uha.user_id = ${userId}
  `;
  const contactIds = await sql<{ id: string }[]>`
    SELECT c.id FROM contacts c
    INNER JOIN user_has_contacts uhc ON uhc.contact_id = c.id
    WHERE uhc.user_id = ${userId}
  `;

  await sql`DELETE FROM users WHERE id = ${userId}`;

  if (addressIds.length > 0) {
    await sql`DELETE FROM addresses WHERE id IN ${sql(addressIds.map(row => row.id))}`;
  }
  if (contactIds.length > 0) {
    await sql`DELETE FROM contacts WHERE id IN ${sql(contactIds.map(row => row.id))}`;
  }
}

export { sql };
