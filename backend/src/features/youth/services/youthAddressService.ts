import type { sql } from '../../../common/db/client.ts';
import type { Addresses } from '../../../common/types/database.ts';
import type { DbRow } from '../../../common/types/db.ts';

type AddressInput = {
  id?: string;
  address: string;
};

/**
 * Synchronizes a youth's active address records and their links inside the caller's transaction.
 * Omitted addresses are deactivated, changed ones updated, and new ones created and linked.
 * @example await setAddresses(trx, youthId, [{ address: '123 Main St' }])
 */
export async function setAddresses(trx: typeof sql, userId: string, addressesData: AddressInput[]): Promise<void> {
  const existingLinks = await trx<{ addressId: string; address: string }[]>`
    SELECT uha.address_id as "addressId", a.address
    FROM user_has_addresses uha
    JOIN addresses a ON uha.address_id = a.id
    WHERE uha.user_id = ${userId} AND uha.active = true
  `;

  const existingAddressMap = new Map(
    existingLinks
      .filter(link => link.addressId)
      .map(link => [link.addressId, {
        address: link.address,
      }]),
  );

  const toInsert: AddressInput[] = [];
  const toUpdate: AddressInput[] = [];
  const requestedIds = new Set<string>();

  for (const addressData of addressesData) {
    if (addressData.id) {
      requestedIds.add(addressData.id);
      const existing = existingAddressMap.get(addressData.id);
      if (existing) {
        const hasChanged = existing.address !== addressData.address;
        if (hasChanged) toUpdate.push(addressData);
      }
    } else {
      toInsert.push(addressData);
    }
  }

  const toDelete = [...existingAddressMap.keys()].filter(id => !requestedIds.has(id));

  if (toDelete.length > 0) {
    await trx`
      UPDATE user_has_addresses
      SET active = false
      WHERE user_id = ${userId} AND address_id IN ${trx(toDelete)}
    `;
  }

  if (toUpdate.length > 0) {
    const ids = toUpdate.map(item => item.id!);
    const addresses = toUpdate.map(item => item.address);

    await trx`
      UPDATE addresses AS a
      SET
        address = updates.address
      FROM (
        SELECT * FROM UNNEST(
          ${trx.array(ids)}::uuid[],
          ${trx.array(addresses)}::text[]
        ) AS t(id, address)
      ) AS updates
      WHERE a.id = updates.id
    `;
  }

  for (const addressData of toInsert) {
    const newAddresses = await trx<DbRow<Addresses>[]>`
      INSERT INTO addresses ${trx({
        address: addressData.address,
      })}
      RETURNING *
    `;

    await trx`
      INSERT INTO user_has_addresses ${trx({
        userId,
        addressId: newAddresses[0].id,
        active: true,
      })}
      ON CONFLICT (user_id, address_id) DO UPDATE SET active = true
    `;
  }
}
