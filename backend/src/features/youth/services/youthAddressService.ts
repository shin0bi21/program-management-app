import { asTransactionSql, sql } from '../../../common/db/client.ts';
import type { Addresses } from '../../../common/types/database.ts';
import type { DbRow } from '../../../common/types/db.ts';
import { createRowAudit, updateRowAudit } from '../../../common/services/auditRow.ts';
import { audit } from '../../../common/services/auditService.ts';

type SqlExecutor = typeof sql;

export type AddressInput = {
  id?: string;
  address: string;
};

export async function setAddresses(userId: string, addressesData: AddressInput[], auditUserId: string, transactionId: string, trx?: SqlExecutor) {
  if (trx) {
    await syncAddresses(trx, userId, addressesData, auditUserId, transactionId);
    return;
  }

  await sql.begin(async (tx) => {
    await syncAddresses(asTransactionSql(tx), userId, addressesData, auditUserId, transactionId);
  });
}

async function syncAddresses(trx: SqlExecutor, userId: string, addressesData: AddressInput[], auditUserId: string, transactionId: string) {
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
      SET active = false, ${updateRowAudit(trx, auditUserId)}
      WHERE user_id = ${userId} AND address_id IN ${trx(toDelete)}
    `;
    for (const addressId of toDelete) {
      const old = existingAddressMap.get(addressId)!;
      await audit(trx, auditUserId, transactionId, 'user_has_addresses', addressId, 'DELETE', { userId, address: old.address }, null);
    }
  }

  if (toUpdate.length > 0) {
    const ids = toUpdate.map(item => item.id!);
    const addresses = toUpdate.map(item => item.address);

    await trx`
      UPDATE addresses AS a
      SET
        address = updates.address,
        ${updateRowAudit(trx, auditUserId)}
      FROM (
        SELECT * FROM UNNEST(
          ${trx.array(ids)}::uuid[],
          ${trx.array(addresses)}::text[]
        ) AS t(id, address)
      ) AS updates
      WHERE a.id = updates.id
    `;
    for (const item of toUpdate) {
      const old = existingAddressMap.get(item.id!)!;
      await audit(trx, auditUserId, transactionId, 'addresses', item.id!, 'UPDATE', { userId, address: old.address }, { userId, address: item.address });
    }
  }

  for (const addressData of toInsert) {
    const newAddresses = await trx<DbRow<Addresses>[]>`
      INSERT INTO addresses ${trx({
        address: addressData.address,
        ...createRowAudit(auditUserId),
      })}
      RETURNING *
    `;

    await trx`
      INSERT INTO user_has_addresses ${trx({
        userId,
        addressId: newAddresses[0].id,
        active: true,
        ...createRowAudit(auditUserId),
      })}
      ON CONFLICT (user_id, address_id) DO UPDATE SET active = true, ${updateRowAudit(trx, auditUserId)}
    `;
    await audit(trx, auditUserId, transactionId, 'addresses', newAddresses[0].id, 'INSERT', null, { userId, address: newAddresses[0].address });
  }
}
