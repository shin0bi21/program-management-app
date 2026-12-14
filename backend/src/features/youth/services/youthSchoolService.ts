import crypto from 'crypto';
import { asTransactionSql, sql } from '../../../common/db/client.ts';
import { NotFoundError, ConflictError, InternalServerError, isUniqueViolation } from '../../../common/errors.ts';
import type { SetSchoolInput } from '../school.schemas.ts';
import { upsertRecord } from '../../../common/services/auditRow.ts';
import { audit } from '../../../common/services/auditService.ts';

interface SchoolRow {
  id: string;
  name: string;
}

/**
 * Creates a school or renames the required target, auditing the change.
 * Missing targets are 404; duplicate names are 409, including concurrent writes.
 * @param data - Validated school name.
 * @param userId - Existing user recorded as the creator or latest editor.
 * @param id - Existing school to rename; omit to create.
 * @returns The saved school's ID and name after the write commits.
 * @example await setSchool({ name: 'Central School' }, userId) // { id: newId, name: 'Central School' }
 */
export async function setSchool(data: SetSchoolInput, userId: string, id?: string): Promise<SchoolRow> {
  const { name } = data;

  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();

    // 1. Lock the existing school as the audit's previous value.
    let previous: SchoolRow | undefined;
    if (id) {
      [previous] = await trx<SchoolRow[]>`SELECT id, name FROM schools WHERE id = ${id} FOR UPDATE`;
      if (!previous) throw new NotFoundError('School not found');
    }

    // 2. Save the school.
    const [written] = await upsertRecord(trx, 'schools', { name }, { id, userId });
    if (!written) throw new InternalServerError('School save returned no record');

    // 3. Read and audit the saved school.
    const [saved] = await trx<SchoolRow[]>`SELECT id, name FROM schools WHERE id = ${written.id}`;
    if (!saved) throw new InternalServerError('Saved school record is unavailable');
    await audit(trx, userId, transactionId, 'schools', saved.id, previous ? 'UPDATE' : 'INSERT',
      previous ? { ...previous } : null, { ...saved });

    return saved;
  }).catch(rethrowSchoolNameConflict);
}

/**
 * Deletes a required school no youth profile uses, auditing its last saved values.
 * Rejects with 404 when the school does not exist and 409 while any youth is linked to it.
 * @param id - School to remove.
 * @param userId - Existing user recorded on the audit row.
 * @returns Resolves after the deletion and its audit row commit.
 * @example await deleteSchool('00000000-0000-0000-0000-000000000000', userId) // 404 for a missing school
 */
export async function deleteSchool(id: string, userId: string) {
  await sql.begin(async tx => {
    const trx = asTransactionSql(tx);

    // 1. Lock the school so no youth can link to it before the delete.
    const [school] = await trx<SchoolRow[]>`SELECT id, name FROM schools WHERE id = ${id} FOR UPDATE`;
    if (!school) throw new NotFoundError('School not found');

    // 2. Keep schools that youth profiles still reference.
    const [linked] = await trx`SELECT 1 FROM youth_profiles WHERE school_id = ${id} LIMIT 1`;
    if (linked) throw new ConflictError('This school is linked to youth and cannot be deleted');

    // 3. Delete and audit the school.
    await trx`DELETE FROM schools WHERE id = ${id}`;
    await audit(trx, userId, crypto.randomUUID(), 'schools', school.id, 'DELETE', { ...school }, null);
  });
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
