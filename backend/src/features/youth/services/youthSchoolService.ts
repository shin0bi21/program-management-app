import { sql } from '../../../common/db/client.ts';
import { ConflictError, isForeignKeyViolation, isUniqueViolation } from '../../../common/errors.ts';
import type { SetSchoolInput } from '../school.schemas.ts';
import { deleteRecord, saveRecord, upsertRecord } from '../../../common/services/dataService.ts';

interface SchoolRow {
  id: string;
  name: string;
}

/**
 * Creates a school or renames the required target, auditing the change.
 * Missing targets are 404; duplicate names are 409, including concurrent writes.
 * @param data - Validated school name.
 * @param userId - Existing user recorded as the creator and on the audit row.
 * @param id - Existing school to rename; omit to create.
 * @returns The saved school's ID and name after the write commits.
 * @example await setSchool({ name: 'Central School' }, userId) // { id: newId, name: 'Central School' }
 */
export async function setSchool(data: SetSchoolInput, userId: string, id?: string): Promise<SchoolRow> {
  return saveRecord({
    operation: 'setSchool',
    table: 'schools',
    userId,
    id,
    notFound: 'School not found',
    read: getSchoolRows,
    write: trx => upsertRecord(trx, 'schools', { name: data.name }, { id }),
  }).catch(rethrowSchoolNameConflict);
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
  await deleteRecord({
    operation: 'deleteSchool',
    table: 'schools',
    userId,
    id,
    notFound: 'School not found',
    read: getSchoolRows,
  }).catch(error => {
    if (isForeignKeyViolation(error, 'fk_youth_profiles_school')) {
      throw Object.assign(new ConflictError('This school is linked to youth and cannot be deleted'), { cause: error });
    }
    throw error;
  });
}

/**
 * Reads one school's canonical fields.
 * @example const [school] = await getSchoolRows(trx, id)
 */
function getSchoolRows(query: typeof sql, id: string) {
  return query<SchoolRow[]>`SELECT id, name FROM schools WHERE id = ${id}`;
}

/**
 * Translates the school name constraint to a contextual 409, preserving its cause.
 * Other failures are rethrown unchanged.
 * @param error - Rejection from a school save transaction.
 * @example rethrowSchoolNameConflict(new Error('offline')) // rethrows that same error
 */
function rethrowSchoolNameConflict(error: unknown): never {
  if (isUniqueViolation(error, 'schools_name_key')) {
    throw Object.assign(new ConflictError('A school with this name already exists'), { cause: error });
  }
  throw error;
}
