import crypto from 'crypto';
import { asTransactionSql, sql } from '../db/client';
import { ConflictError, NotFoundError, InternalServerError, isUniqueViolation } from '../errors';
import { programAccessPredicate } from '../policies/programAccessPolicy';
import { rethrowEnrollmentConflict } from './programming/programCycles/enrollmentConflict';
import type { AccessTokenPayload } from '../types/auth';
import type { SetProgramInput } from '../validation/programSchemas';
import { getProgramCycleRowsByKeys, getProgramCycleYouthIds, type ProgramCycleKey } from './programming/programCycles/programCycleRowQuery';
import { getYouthRows, type YouthRow } from './youth/youthRowQuery';
import { getProgramRows, type ProgramRow, type YouthProgramRow } from './programming/programs/programRowQuery';
import { audit } from './shared/auditService';

/**
 * Lists youth program lookup rows by title, optionally restricted to the user's program scope.
 * @param user - User whose program scope applies when assignedOnly is true.
 * @param assignedOnly - Whether to limit results to programs the user can access.
 * @example await getPrograms(assignedStaff, true) // Only programs assigned to this staff member.
 */
export function getPrograms(user: AccessTokenPayload, assignedOnly = false) {
  // 1. Load matching programs.
  const scope = assignedOnly ? programAccessPredicate(user, sql`p.id`) : sql`TRUE`;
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
  const transactionId = crypto.randomUUID();

  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);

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
    const rows = await trx<{ id: string }[]>`
      INSERT INTO programs (
        id, title, min_age, max_age, enrollment_required, description,
        default_day_of_week, default_start_time, default_end_time, created_by, updated_by
      ) VALUES (
        ${id ?? crypto.randomUUID()}, ${title}, ${data.minAge ?? null}, ${data.maxAge ?? null},
        ${data.enrollmentRequired}, ${data.description ?? null},
        ${data.defaultDayOfWeek}, ${data.defaultStartTime}, ${data.defaultEndTime}, ${user.userId}, ${user.userId}
      )
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title, min_age = EXCLUDED.min_age, max_age = EXCLUDED.max_age,
        enrollment_required = EXCLUDED.enrollment_required, description = EXCLUDED.description,
        default_day_of_week = EXCLUDED.default_day_of_week, default_start_time = EXCLUDED.default_start_time,
        default_end_time = EXCLUDED.default_end_time, updated_by = EXCLUDED.updated_by, updated_at = NOW()
      RETURNING id
    `;
    if (!rows[0]) throw new InternalServerError('Program save returned no record');

    // 5. Read and audit the canonical saved program.
    const [program] = await getProgramRows(trx`p.id = ${rows[0].id}`, trx) as YouthProgramRow[];
    if (!program) throw new InternalServerError('Saved program record is unavailable');
    await audit(trx, user.userId, transactionId, 'programs', program.id, previous ? 'UPDATE' : 'INSERT',
      previous ? { ...previous } : null, { ...program });

    // 6. Return the program with its affected rows.
    const keys = await trx<ProgramCycleKey[]>`
      SELECT program_id, cycle_id
      FROM program_cycle_assignments
      WHERE program_id = ${program.id}
      ORDER BY cycle_id
    `;
    const updatedProgramCycles = user.permissions.includes('read:programs')
      ? await getProgramCycleRowsByKeys(trx, user, keys) : [];
    let updatedYouth: YouthRow[] = [];
    if (user.permissions.includes('read:youth_profiles')) {
      const youthIds = await getProgramCycleYouthIds(trx, keys);
      updatedYouth = await getYouthRows(trx`youth.id = ANY(${trx.array(youthIds)}::uuid[])`, trx);
    }

    return { program, updatedProgramCycles, removedProgramCycles: [], createdProgramCycles: [], updatedYouth };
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
