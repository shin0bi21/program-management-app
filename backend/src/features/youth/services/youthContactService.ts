import type { sql } from '../../../common/db/client.ts';
import type { Contacts } from '../../../common/types/database.ts';
import type { DbRow } from '../../../common/types/db.ts';

type ContactInput = {
  id?: string;
  phoneNumber: string;
  type: string;
};

/**
 * Synchronizes a youth's active contact records and their links inside the caller's transaction.
 * Omitted contacts are deactivated, changed ones updated, and new ones created and linked.
 * @example await setContacts(trx, youthId, [{ phoneNumber: '4165550100', type: 'parent' }])
 */
export async function setContacts(trx: typeof sql, userId: string, contactsData: ContactInput[]): Promise<void> {
  const existingLinks = await trx<{ contactId: string; phoneNumber: string | null; type: string }[]>`
    SELECT uhc.contact_id as "contactId", c.phone_number as "phoneNumber", c.type
    FROM user_has_contacts uhc
    JOIN contacts c ON uhc.contact_id = c.id
    WHERE uhc.user_id = ${userId} AND uhc.active = true
  `;

  const existingContactMap = new Map(
    existingLinks
      .filter(link => link.contactId)
      .map(link => [link.contactId, {
        phoneNumber: link.phoneNumber || '',
        type: link.type,
      }]),
  );

  const toInsert: ContactInput[] = [];
  const toUpdate: ContactInput[] = [];
  const requestedIds = new Set<string>();

  for (const contactData of contactsData) {
    if (contactData.id) {
      requestedIds.add(contactData.id);
      const existing = existingContactMap.get(contactData.id);
      if (existing) {
        const hasChanged =
          existing.phoneNumber !== contactData.phoneNumber ||
          existing.type !== contactData.type;
        if (hasChanged) toUpdate.push(contactData);
      }
    } else {
      toInsert.push(contactData);
    }
  }

  const toDelete = [...existingContactMap.keys()].filter(id => !requestedIds.has(id));

  if (toDelete.length > 0) {
    await trx`
      UPDATE user_has_contacts
      SET active = false
      WHERE user_id = ${userId} AND contact_id IN ${trx(toDelete)}
    `;
  }

  if (toUpdate.length > 0) {
    const ids = toUpdate.map(item => item.id!);
    const phoneNumbers = toUpdate.map(item => item.phoneNumber);
    const types = toUpdate.map(item => item.type);

    await trx`
      UPDATE contacts AS c
      SET
        phone_number = updates.phone_number,
        type = updates.type::contact_type
      FROM (
        SELECT * FROM UNNEST(
          ${trx.array(ids)}::uuid[],
          ${trx.array(phoneNumbers)}::text[],
          ${trx.array(types)}::text[]
        ) AS t(id, phone_number, type)
      ) AS updates
      WHERE c.id = updates.id
    `;
  }

  for (const contactData of toInsert) {
    const newContacts = await trx<DbRow<Contacts>[]>`
      INSERT INTO contacts ${trx({
        phoneNumber: contactData.phoneNumber,
        type: contactData.type,
      })}
      RETURNING *
    `;

    await trx`
      INSERT INTO user_has_contacts ${trx({
        userId,
        contactId: newContacts[0].id,
        active: true,
      })}
      ON CONFLICT (user_id, contact_id) DO UPDATE SET active = true
    `;
  }
}
