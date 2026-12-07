import crypto from 'crypto';
import { asTransactionSql, sql } from '../../../../common/db/client.ts';
import { ConflictError, NotFoundError, InternalServerError, isUniqueViolation } from '../../../../common/errors.ts';
import { programAccessScope } from '../../../../common/policies/program.policies.ts';
import { rethrowEnrollmentConflict } from './rosterModal/enrollmentConflict.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { SetProgramInput } from '../program.schemas.ts';
import { getProgramCycleRowsByKeys, getProgramCycleYouthIds, type ProgramCycleKey } from './programCycles/programCycleRowQuery.ts';
import { getYouthRows, type YouthRow } from '../../../youth/services/youthRowQuery.ts';
import { getProgramRows, type ProgramRow, type YouthProgramRow } from './programRowQuery.ts';
import { audit } from '../../../../common/services/auditService.ts';
import { upsertRecord } from '../../../../common/services/auditRow.ts';

/**
 * Lists youth program lookup rows by title, optionally restricted to the user's program scope.
 * @param user - User whose program scope applies when assignedOnly is true.
 * @param assignedOnly - Whether to limit results to programs the user can access.
 * @example await getPrograms(assignedStaff, true) // Only programs assigned to this staff member.
 */
export function getPrograms(user: AccessTokenPayload, assignedOnly = false) {
  // 1. Load matching programs.
  const scope = assignedOnly ? programAccessScope(user, sql`p.id`) : sql`TRUE`;
  return sql<YouthProgramRow[]>`
    ${getProgramRows(sql`p.type = 'youth' AND (${scope})`)}
    ORDER BY title ASC
  `;
}

/**
 * Creates or replaces a youth program and audits the canonical change; duplicate titles are 409.
 * The caller must authorize the write.
 * @param data - Validated program settings; the title is trimmed before storage.
 * @param user - User recorded on the save; their read permissions gate the related rows.
 * @param id - Existing program to replace; omit to create. Unknown IDs are 404.
 * @returns The saved program with its affected program-cycle and youth rows.
 * @example await setProgram({ ...validatedSettings, title: ' Leadership ' }, user) // program.title is 'Leadership'.
 */
export async function setProgram(data: SetProgramInput, user: AccessTokenPayload, id?: string) {
  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();

    // 1. Lock the existing program as the audit's previous value.
    let previous: ProgramRow | undefined;
    if (id) {
      [previous] = await trx<ProgramRow[]>`
        ${getProgramRows(trx`p.id = ${id} AND p.type = 'youth'`, trx)}
        FOR UPDATE OF p
      `;
      if (!previous) throw new NotFoundError('Program not found');
    }

    // 2. Check the program title case-insensitively.
    const title = data.title.trim();
    const duplicates = await trx<{ id: string }[]>`
      SELECT id
      FROM programs
      WHERE LOWER(title) = LOWER(${title}) ${id ? trx`AND id != ${id}` : trx``}
      LIMIT 1
    `;
    if (duplicates.length) throw new ConflictError('A program with this title already exists');

    // 3. Lock affected cycles in a shared order before changing enrollment mode.
    if (previous && previous.enrollmentRequired !== data.enrollmentRequired) {
      await trx`
        SELECT cycle.id
        FROM program_cycles cycle
        WHERE EXISTS (
          SELECT 1
          FROM program_enrollments enrollment
          WHERE enrollment.program_id = ${previous.id} AND enrollment.cycle_id = cycle.id
        )
        ORDER BY cycle.id
        FOR NO KEY UPDATE
      `;
    }

    // 4. Save the program, preserving its creation metadata.
    const values = {
      title,
      minAge: data.minAge ?? null,
      maxAge: data.maxAge ?? null,
      enrollmentRequired: data.enrollmentRequired,
      description: data.description ?? null,
      defaultDayOfWeek: data.defaultDayOfWeek,
      defaultStartTime: data.defaultStartTime,
      defaultEndTime: data.defaultEndTime,
    };
    const [written] = await upsertRecord(trx, 'programs', values, { id, userId: user.userId });
    if (!written) throw new InternalServerError('Program save returned no record');

    // 5. Read and audit the canonical saved program.
    const [saved] = await getProgramRows(trx`p.id = ${written.id}`, trx) as YouthProgramRow[];
    if (!saved) throw new InternalServerError('Saved program record is unavailable');
    await audit(trx, user.userId, transactionId, 'programs', saved.id, previous ? 'UPDATE' : 'INSERT',
      previous ? { ...previous } : null, { ...saved });

    // 6. Return the program with its affected rows.
    const keys = await trx<ProgramCycleKey[]>`
      SELECT program_id, cycle_id
      FROM program_cycle_assignments
      WHERE program_id = ${saved.id}
      ORDER BY cycle_id
    `;
    const updatedProgramCycles = user.permissions.includes('read:programs')
      ? await getProgramCycleRowsByKeys(trx, user, keys) : [];
    let updatedYouth: YouthRow[] = [];
    if (user.permissions.includes('read:youth_profiles')) {
      const youthIds = await getProgramCycleYouthIds(trx, keys);
      updatedYouth = await getYouthRows(trx`youth.id = ANY(${trx.array(youthIds)}::uuid[])`, trx);
    }

    return { program: saved, updatedProgramCycles, removedProgramCycles: [], createdProgramCycles: [], updatedYouth };
  }).catch(rethrowProgramConflict);
}

/**
 * Reports duplicate titles and enrollment conflicts caused by program mode changes.
 * Other failures propagate unchanged.
 * @param error - Database or transaction failure to rethrow, retaining the original cause for duplicates.
 * @example rethrowProgramConflict(Object.assign(new Error('duplicate'), { code: '23505', constraint_name: 'programs_title_key' })) // Throws a contextual 409.
 */
function rethrowProgramConflict(error: unknown): never {
  if (isUniqueViolation(error, 'programs_title_key')) {
    throw Object.assign(new ConflictError('A program with this title already exists'), { cause: error });
  }
  rethrowEnrollmentConflict(error);
}
