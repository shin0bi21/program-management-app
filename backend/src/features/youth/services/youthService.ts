import { sql } from '../../../common/db/client.ts';
import { InternalServerError, NotFoundError } from '../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../common/types/auth.ts';
import { transaction, upsertRecord } from '../../../common/services/dataService.ts';
import { inviteYouthAccount } from '../../settings/accounts/services/accountService.ts';
import { setAddresses } from './youthAddressService.ts';
import { setContacts } from './youthContactService.ts';
import type { SetYouthContactsInput, SetYouthInput } from '../youth.schemas.ts';
import { getYouthRows, type YouthRow } from './youthRowQuery.ts';

/**
 * Loads one youth profile, including participation, addresses, and contacts.
 * @param id - Youth ID to look up; a missing profile produces a 404 error.
 * @example getYouthProfile(youthId) // returns the profile or throws NotFoundError
 */
export async function getYouthProfile(id: string): Promise<YouthRow> {
  // 1. Load the youth profile.
  const [profile] = await sql<YouthRow[]>`
    ${getYouthRows(sql`youth.id = ${id}`)}
    LIMIT 1
  `;
  if (!profile) throw new NotFoundError('Youth profile not found');
  return profile;
}

/**
 * Returns the youth role's ID for creating youth users.
 * @param trx - Connection or transaction that creates the user.
 * @example await getYouthRoleId(trx) // 'b1f…'
 */
export async function getYouthRoleId(trx: typeof sql) {
  const [role] = await trx<{ id: string }[]>`SELECT id FROM user_roles WHERE name = 'youth'`;
  if (!role) throw new InternalServerError('Youth role is missing');
  return role.id;
}

/**
 * Creates or replaces a youth profile with its addresses and contacts in one audited operation.
 * After commit, a supplied email invites a youth who has no account yet; invitation failures reject
 * after the profile has been saved.
 * @param data - Validated profile fields. An omitted DOB keeps the saved value; explicit null records an unknown DOB.
 * Omitted addresses and contacts are removed.
 * @param user - Staff user recorded on the save.
 * @param id - Existing youth to replace; omit to create. Unknown or non-youth IDs are 404.
 * @returns The canonical saved profile with its participation, addresses, and contacts.
 * @example setYouth({ firstName: 'Sam', lastName: 'Lee' }, user, youthId) // canonical saved youth
 */
export async function setYouth(data: SetYouthInput, user: AccessTokenPayload, id?: string): Promise<YouthRow> {
  const youth = await transaction(user.userId, 'setYouth', async trx => {
    // 1. Read the existing profile, rejecting an unknown youth.
    const [previous] = id ? await getYouthRows(trx`youth.id = ${id}`, trx) : [];
    if (id && !previous) throw new NotFoundError('Youth profile not found');

    // 2. Save the youth's name, then the profile keyed by that youth.
    const [written] = await upsertRecord(trx, 'users', { firstName: data.firstName, lastName: data.lastName }, {
      id, createOnly: { roleId: await getYouthRoleId(trx) },
    });
    if (!written) throw new InternalServerError('Youth save returned no record');

    const profile = {
      dateOfBirth: data.dateOfBirth === undefined ? previous?.dateOfBirth ?? null : data.dateOfBirth,
      schoolId: data.schoolId ?? null,
    };
    await trx`
      INSERT INTO youth_profiles ${trx({ userId: written.id, ...profile })}
      ON CONFLICT (user_id) DO UPDATE
      SET ${trx(profile)}
    `;

    // 3. Replace the saved addresses and contacts with the submitted lists.
    await setAddresses(trx, written.id, data.addresses ?? []);
    await setContacts(trx, written.id, data.contacts ?? []);

    // 4. Read the canonical saved profile.
    const [saved] = await getYouthRows(trx`youth.id = ${written.id}`, trx);
    if (!saved) throw new InternalServerError('Saved youth profile is unavailable');

    return saved;
  });

  // 5. Invite the supplied email after commit when the youth has no account yet.
  if (!data.email || youth.account) return youth;
  return { ...youth, account: await inviteYouthAccount(youth.id, data.email, user.userId) };
}

/**
 * Replaces a youth's contacts after checking submitted contact IDs.
 * @param id - ID of the youth whose contacts should be replaced.
 * @param data - Complete list of contacts to keep; an empty list removes all active contacts.
 * @param currentUserId - Signed-in user recorded on the change.
 * @example setYouthContacts(youthId, data, currentUserId)
 */
export async function setYouthContacts(id: string, data: SetYouthContactsInput, currentUserId: string) {
  // 1. Normalize the submitted contact IDs.
  const contacts = data.contacts.map(contact => ({
    ...contact,
    ...(contact.id ? { id: contact.id.toLowerCase() } : {}),
  }));

  await transaction(currentUserId, 'setYouthContacts', async trx => {
    // 2. Lock the youth profile.
    const profiles = await trx`
      SELECT profile.user_id
      FROM youth_profiles profile
      INNER JOIN users youth ON youth.id = profile.user_id
      INNER JOIN user_roles role ON role.id = youth.role_id
      WHERE profile.user_id = ${id} AND role.name = 'youth'
      FOR UPDATE OF profile
    `;
    if (!profiles.length) throw new NotFoundError('Youth profile not found');

    // 3. Check that submitted contacts belong to this youth.
    const activeContacts = await trx<{ contactId: string }[]>`
      SELECT contact_id
      FROM user_has_contacts
      WHERE user_id = ${id} AND active = true
    `;
    const activeContactIds = new Set(activeContacts.map(contact => contact.contactId));
    const hasUnavailableContact = contacts.some(contact => (
      contact.id !== undefined && !activeContactIds.has(contact.id)
    ));
    if (hasUnavailableContact) throw new NotFoundError('One or more youth contacts were not found');

    // 4. Save the replacement contacts.
    await setContacts(trx, id, contacts);
  });

  // 5. Return the saved profile.
  return getYouthProfile(id);
}
