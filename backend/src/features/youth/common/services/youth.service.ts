import { sql, type QuerySql, type TransactionSql } from '../../../../common/db/client.ts';
import { InternalServerError, NotFoundError } from '../../../../common/errors.ts';
import { transaction, setRow, lockRow, validateRow } from '../../../../common/services/dataService.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { Addresses, Contacts } from '../../../../common/types/database.ts';
import type { DbRow } from '../../../../common/types/db.ts';
import { normalizeSearch } from '../../../../common/utils/normalizeSearch.ts';
import { inviteYouthAccount } from '../../../admin/accounts/common/services/account.service.ts';
import type { SetYouthContactsInput, SetYouthInput, YouthFilters, YouthProfile } from '../contracts/youth.schemas.ts';

const YOUTH_TABLE = 'users';
const YOUTH_NOT_FOUND = 'Youth profile not found';

/**
 * Builds youth profiles for table lists, direct reads, and save responses.
 * @param appliedFilters - Additional SQL conditions using the youth, profile, or school aliases.
 * @param query - Database connection to use; pass trx to read inside an existing transaction.
 * @returns An unexecuted query for matching profiles, including the active program and contacts.
 * @example getYouthRows(sql`youth.id = ${youthId}`) // query for one youth
 */
export function getYouthRows(appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  return query<YouthProfile[]>`
    SELECT
      youth.id,
      youth.first_name,
      youth.last_name,
      youth.created_at,

      profile.date_of_birth,
      profile.school_id,

      school.name AS school_name,

      CASE
        WHEN credentials.user_id IS NULL THEN NULL
        ELSE json_build_object(
          'email', credentials.email,
          'status', credentials.status
        )
      END AS account,
      (
        SELECT json_build_object(
          'programId', program.id,
          'program', program.title
        )
        FROM programs program
        WHERE program.enrollment_required = TRUE
          AND EXISTS (
            SELECT 1
            FROM program_enrollments enrollment
            INNER JOIN program_cycles cycle ON cycle.id = enrollment.cycle_id
            WHERE enrollment.program_id = program.id AND enrollment.youth_id = youth.id
              AND enrollment.enrolled_on <= CURRENT_DATE
              AND (enrollment.withdrawn_on IS NULL OR enrollment.withdrawn_on > CURRENT_DATE)
              AND CURRENT_DATE BETWEEN cycle.starts_on AND cycle.ends_on
          )
      ) AS active_program,
      (
        SELECT json_agg(
          json_build_object(
            'id', address.id,
            'address', address.address
          )
        )
        FROM addresses address
        INNER JOIN user_has_addresses address_link ON address_link.address_id = address.id
        WHERE address_link.user_id = youth.id AND address_link.active = true
      ) AS addresses,
      (
        SELECT json_agg(
          json_build_object(
            'id', contact.id,
            'phoneNumber', contact.phone_number,
            'type', contact.type
          )
        )
        FROM contacts contact
        INNER JOIN user_has_contacts contact_link ON contact_link.contact_id = contact.id
        WHERE contact_link.user_id = youth.id AND contact_link.active = true
      ) AS contacts
    FROM users youth
    INNER JOIN youth_profiles profile ON profile.user_id = youth.id
    INNER JOIN user_roles role ON role.id = youth.role_id
    LEFT JOIN schools school ON school.id = profile.school_id
    LEFT JOIN user_credentials credentials ON credentials.user_id = youth.id
    WHERE role.name = 'youth' AND ${appliedFilters}
  `;
}

/**
 * Builds program, cycle, school, and search conditions for the youth profile query.
 * @param filterValues - Selected program, cycle, and school IDs and search text after request validation.
 * @example buildYouthFilters(filterValues) // SQL conditions for canonical youth rows
 */
export function buildYouthFilters(filterValues: YouthFilters) {
  // 1. Collect the selected filters.
  const filters = [];

  if (filterValues.programIds.length || filterValues.cycleIds.length) {
    let enrollmentFilters = sql``;
    let attendanceFilters = sql``;
    if (filterValues.programIds.length) {
      const programIds = sql.array(filterValues.programIds);
      enrollmentFilters = sql`AND enrollment.program_id = ANY(${programIds}::uuid[])`;
      attendanceFilters = sql`AND attendance_program.id = ANY(${programIds}::uuid[])`;
    }
    if (filterValues.cycleIds.length) {
      const cycleIds = sql.array(filterValues.cycleIds);
      enrollmentFilters = sql`${enrollmentFilters} AND enrollment.cycle_id = ANY(${cycleIds}::uuid[])`;
      attendanceFilters = sql`${attendanceFilters} AND EXISTS (
        SELECT 1
        FROM program_cycles selected_cycle
        WHERE selected_cycle.id = ANY(${cycleIds}::uuid[])
          AND program_session.date BETWEEN selected_cycle.starts_on AND selected_cycle.ends_on
      )`;
    }
    filters.push(sql`(
        EXISTS (
          SELECT 1
          FROM program_enrollments enrollment
          WHERE enrollment.youth_id = profile.user_id
            ${enrollmentFilters}
            AND enrollment.withdrawn_on IS NULL
        )
        OR EXISTS (
          SELECT 1
          FROM attendance_records program_attendance
          INNER JOIN program_sessions program_session ON program_session.id = program_attendance.session_id
          INNER JOIN programs attendance_program ON attendance_program.id = program_session.program_id
          WHERE program_attendance.youth_id = profile.user_id
            AND attendance_program.enrollment_required = FALSE
            ${attendanceFilters}
        )
      )`);
  }

  if (filterValues.schoolIds.length) {
    filters.push(sql`profile.school_id = ANY(${sql.array(filterValues.schoolIds)}::uuid[])`);
  }

  if (filterValues.search) {
    const search = normalizeSearch(filterValues.search);
    filters.push(sql`(
        CONCAT_WS(' ', youth.first_name, youth.last_name, school.name) ILIKE ${search} ESCAPE '\\'
        OR EXISTS (
          SELECT 1
          FROM program_enrollments search_enrollment
          INNER JOIN program_cycles search_cycle ON search_cycle.id = search_enrollment.cycle_id
          INNER JOIN programs search_program ON search_program.id = search_enrollment.program_id
          WHERE search_enrollment.youth_id = profile.user_id
            AND CONCAT_WS(' ', search_program.title, search_cycle.title) ILIKE ${search} ESCAPE '\\'
        )
        OR EXISTS (
          SELECT 1
          FROM attendance_records search_attendance
          INNER JOIN program_sessions search_session ON search_session.id = search_attendance.session_id
          LEFT JOIN program_cycles search_cycle ON search_session.date BETWEEN search_cycle.starts_on AND search_cycle.ends_on
          INNER JOIN programs search_program ON search_program.id = search_session.program_id
          WHERE search_attendance.youth_id = profile.user_id
            AND search_program.enrollment_required = FALSE
            AND CONCAT_WS(' ', search_program.title, search_cycle.title)
              ILIKE ${search} ESCAPE '\\'
        )
      )`);
  }

  // 2. Apply the selected filters.
  let appliedFilters = sql`TRUE`;
  for (const filter of filters) {
    appliedFilters = sql`${appliedFilters} AND ${filter}`;
  }
  return appliedFilters;
}

/**
 * Loads one youth profile, including participation, addresses, and contacts.
 * @param id - Youth ID to look up; a missing profile produces a 404 error.
 * @example getYouthProfile(youthId) // returns the profile or throws NotFoundError
 */
export async function getYouthProfile(id: string): Promise<YouthProfile> {
  // 1. Load the youth profile.
  const [profile] = await sql<YouthProfile[]>`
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
export async function getYouthRoleId(trx: TransactionSql) {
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
 * @returns The saved profile with its participation, addresses, and contacts.
 * @example setYouth({ firstName: 'Sam', lastName: 'Lee' }, user, youthId) // the saved youth
 */
export async function setYouth(data: SetYouthInput, user: AccessTokenPayload, id?: string): Promise<YouthProfile> {
  const youth = await transaction(user.userId, async trx => {
    let previous: YouthProfile | undefined;
    if (id) previous = await lockYouth(trx, id);

    // 1. Save the youth's name, then their profile.
    const userValues = id
      ? { firstName: data.firstName, lastName: data.lastName }
      : { firstName: data.firstName, lastName: data.lastName, roleId: await getYouthRoleId(trx) };
    const row = await setRow(trx, YOUTH_TABLE, userValues, id);

    const profile = {
      dateOfBirth: data.dateOfBirth === undefined ? previous?.dateOfBirth ?? null : data.dateOfBirth,
      schoolId: data.schoolId ?? null,
    };
    await trx`
      INSERT INTO youth_profiles ${trx({ userId: row.id, ...profile })}
      ON CONFLICT (user_id) DO UPDATE
      SET ${trx(profile)}
    `;

    // 2. Replace the saved addresses and contacts with the submitted lists.
    await setAddresses(trx, row.id, data.addresses ?? []);
    await setContacts(trx, row.id, data.contacts ?? []);

    return validateRow(await getYouthRows(trx`youth.id = ${row.id}`, trx), YOUTH_TABLE);
  });

  // Invite the supplied email after commit when the youth has no account yet.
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
  const { contacts } = data;

  return transaction(currentUserId, async trx => {
    await lockYouth(trx, id);

    // 1. Check that submitted contacts belong to this youth.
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

    // 2. Save the replacement contacts.
    await setContacts(trx, id, contacts);

    return validateRow(await getYouthRows(trx`youth.id = ${id}`, trx), YOUTH_TABLE);
  });
}

/**
 * Locks and reads one youth profile; missing rows are 404.
 * @example const youth = await lockYouth(trx, id)
 */
function lockYouth(trx: TransactionSql, id: string) {
  return lockRow(trx, YOUTH_TABLE, id, () => getYouthRows(trx`youth.id = ${id}`, trx), YOUTH_NOT_FOUND);
}

type AddressInput = {
  id?: string;
  address: string;
};

/**
 * Synchronizes a youth's active address records and their links inside the caller's transaction.
 * Omitted addresses are deactivated, changed ones updated, and new ones created and linked.
 * @example await setAddresses(trx, youthId, [{ address: '123 Main St' }])
 */
export async function setAddresses(trx: TransactionSql, userId: string, addressesData: AddressInput[]): Promise<void> {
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
    const [newAddress] = await trx<DbRow<Addresses>[]>`
      INSERT INTO addresses ${trx({
        address: addressData.address,
      })}
      RETURNING *
    `;
    if (!newAddress) throw new InternalServerError('Address creation returned no record');

    await trx`
      INSERT INTO user_has_addresses ${trx({
        userId,
        addressId: newAddress.id,
        active: true,
      })}
      ON CONFLICT (user_id, address_id) DO UPDATE SET active = true
    `;
  }
}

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
export async function setContacts(trx: TransactionSql, userId: string, contactsData: ContactInput[]): Promise<void> {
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
    const [newContact] = await trx<DbRow<Contacts>[]>`
      INSERT INTO contacts ${trx({
        phoneNumber: contactData.phoneNumber,
        type: contactData.type,
      })}
      RETURNING *
    `;
    if (!newContact) throw new InternalServerError('Contact creation returned no record');

    await trx`
      INSERT INTO user_has_contacts ${trx({
        userId,
        contactId: newContact.id,
        active: true,
      })}
      ON CONFLICT (user_id, contact_id) DO UPDATE SET active = true
    `;
  }
}
