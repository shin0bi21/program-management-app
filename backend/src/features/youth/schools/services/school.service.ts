import { sql } from '../../../../common/db/client.ts';
import type { ConstraintErrors } from '../../../../common/errors.ts';
import type { SchoolReference } from '../../../../common/referenceData/contracts/referenceData.schemas.ts';
import type { SetSchoolInput } from '../contracts/school.schemas.ts';
import { deleteData, saveData, upsertRecord } from '../../../../common/services/dataService.ts';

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
export async function setSchool(data: SetSchoolInput, userId: string, id?: string): Promise<SchoolReference> {
  return saveData({
    table: 'schools',
    userId,
    id,
    notFound: 'School not found',
    constraints: SCHOOL_CONSTRAINTS,
    read: getSchoolRows,
    write: trx => upsertRecord(trx, 'schools', { name: data.name }, { id }),
  });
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
  await deleteData({
    table: 'schools',
    userId,
    id,
    notFound: 'School not found',
    constraints: SCHOOL_CONSTRAINTS,
    read: getSchoolRows,
  });
}

/**
 * Reads one school by ID.
 * @example const [school] = await getSchoolRows(trx, id)
 */
function getSchoolRows(query: typeof sql, id: string) {
  return query<SchoolReference[]>`SELECT id, name FROM schools WHERE id = ${id}`;
}
