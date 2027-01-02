import type { TransactionSql } from '../../../../common/db/client.ts';
import type { ConstraintErrors } from '../../../../common/errors.ts';
import type { SchoolReference } from '../../../../common/referenceData/schools/contracts/schoolReferenceData.schemas.ts';
import type { SetSchoolInput } from '../contracts/school.schemas.ts';
import { transaction, insertRow, updateRow, deleteRow, lockRow, validateRow } from '../../../../common/services/dataService.ts';

const SCHOOL_TABLE = 'schools';
const SCHOOL_NOT_FOUND = 'School not found';
const SCHOOL_CONSTRAINTS: ConstraintErrors = {
  schools_name_key: 'A school with this name already exists',
  fk_youth_profiles_school: 'School cannot be deleted because youth profiles reference it',
};

/**
 * Creates a school or renames the required target, auditing the change.
 * Missing targets are 404; duplicate names are 409, including concurrent writes.
 * @param data - Validated school name.
 * @param userId - Existing user recorded as the creator and on the audit row.
 * @param id - Existing school to rename; omit to create.
 * @returns The saved school's ID and name after the write commits.
 * @example await setSchool({ name: 'Central School' }, userId) // { id: newId, name: 'Central School' }
 */
export function setSchool(data: SetSchoolInput, userId: string, id?: string): Promise<SchoolReference> {
  return transaction(userId, async trx => {
    if (id !== undefined) await lockSchool(trx, id);

    const row = id === undefined
      ? await insertRow(trx, SCHOOL_TABLE, { name: data.name })
      : await updateRow(trx, SCHOOL_TABLE, { name: data.name }, id);
    return validateRow(await getSchoolRows(trx, row.id), SCHOOL_TABLE);
  }, SCHOOL_CONSTRAINTS);
}

/**
 * Deletes a required school no youth profile uses, auditing its last saved values.
 * Rejects with 404 when the school does not exist and 409 while the youth school foreign key keeps it.
 * @param id - School to remove.
 * @param userId - Existing user recorded on the audit row.
 * @returns Resolves after the deletion and its audit row commit.
 * @example await deleteSchool('00000000-0000-0000-0000-000000000000', userId) // 404 for a missing school
 */
export async function deleteSchool(id: string, userId: string): Promise<void> {
  await transaction(userId, async trx => {
    await lockSchool(trx, id);
    await deleteRow(trx, SCHOOL_TABLE, id);
  }, SCHOOL_CONSTRAINTS);
}

/**
 * Locks and reads one school; missing rows are 404.
 * @example const school = await lockSchool(trx, id)
 */
function lockSchool(trx: TransactionSql, id: string) {
  return lockRow(trx, SCHOOL_TABLE, id, () => getSchoolRows(trx, id), SCHOOL_NOT_FOUND);
}

/**
 * Reads one school by ID.
 * @example const [school] = await getSchoolRows(trx, id)
 */
function getSchoolRows(query: TransactionSql, id: string) {
  return query<SchoolReference[]>`SELECT id, name FROM schools WHERE id = ${id}`;
}
