import { sql } from '../../../../common/db/client.ts';
import type { ConstraintErrors } from '../../../../common/errors.ts';
import { programAccessScope } from '../../../../common/policies/program.policies.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { Program, SetProgramInput } from '../../../../contracts/programming/programs/program.schemas.ts';
import type { ProgramCycleKey } from '../../../../contracts/programming/programs/programCycle.schemas.ts';
import { getProgramCycleRowsByKeys, getProgramCycleYouthIds } from './programCycles/programCycleRowQuery.ts';
import { getYouthRows } from '../../../youth/services/youthRowQuery.ts';
import type { YouthProfile } from '../../../../contracts/youth/youth.schemas.ts';
import { getProgramRows } from './programRowQuery.ts';
import { saveData, upsertRecord } from '../../../../common/services/dataService.ts';

const PROGRAM_CONSTRAINTS: ConstraintErrors = {
  programs_title_key: 'A program with this title already exists',
  program_enrollments_one_program_per_youth: 'Youth can only be enrolled in one program at a time',
};

/**
 * Lists youth program lookup rows by title, optionally restricted to the user's program scope.
 * @param user - User whose program scope applies when assignedOnly is true.
 * @param assignedOnly - Whether to limit results to programs the user can access.
 * @example await getPrograms(assignedStaff, true) // Only programs assigned to this staff member.
 */
export function getPrograms(user: AccessTokenPayload, assignedOnly = false) {
  // 1. Load matching programs.
  const scope = assignedOnly ? programAccessScope(user, sql`p.id`) : sql`TRUE`;
  return sql<Program[]>`
    ${getProgramRows(sql`p.type = 'youth' AND (${scope})`)}
    ORDER BY title ASC
  `;
}

/**
 * Creates or replaces a youth program; duplicate titles, in any letter case, are 409.
 * The caller must authorize the write.
 * @param data - Validated program settings; the title is trimmed before storage.
 * @param user - User recorded on the save; their read permissions gate the related rows.
 * @param id - Existing program to replace; omit to create. Unknown IDs are 404.
 * @returns The saved program with its cycle and youth rows, for the page to refresh.
 * @example await setProgram({ ...validatedSettings, title: ' Leadership ' }, user) // program.title is 'Leadership'.
 */
export async function setProgram(data: SetProgramInput, user: AccessTokenPayload, id?: string) {
  // 1. Save the program.
  const program = await saveData({
    table: 'programs',
    userId: user.userId,
    id,
    notFound: 'Program not found',
    constraints: PROGRAM_CONSTRAINTS,
    read: (trx, programId) => trx<Program[]>`${getProgramRows(trx`p.id = ${programId} AND p.type = 'youth'`, trx)}`,
    write: async (trx, previous) => {
      // 1. Before switching whether enrollment is required, lock the cycles holding this program's enrollments, in ID order.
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

      // 2. Save the settings. The database rejects a title another program already uses, ignoring letter case.
      return upsertRecord(trx, 'programs', {
        title: data.title.trim(),
        minAge: data.minAge ?? null,
        maxAge: data.maxAge ?? null,
        enrollmentRequired: data.enrollmentRequired,
        description: data.description ?? null,
        defaultDayOfWeek: data.defaultDayOfWeek,
        defaultStartTime: data.defaultStartTime,
        defaultEndTime: data.defaultEndTime,
      }, { id });
    },
  });

  // 2. Return the program with its cycle and youth rows, so the page can refresh them.
  const keys = await sql<ProgramCycleKey[]>`
    SELECT program_id, cycle_id
    FROM program_cycle_assignments
    WHERE program_id = ${program.id}
    ORDER BY cycle_id
  `;
  const updatedProgramCycles = user.permissions.includes('read:programs')
    ? await getProgramCycleRowsByKeys(sql, user, keys) : [];
  let updatedYouth: YouthProfile[] = [];
  if (user.permissions.includes('read:youth_profiles')) {
    const youthIds = await getProgramCycleYouthIds(sql, keys);
    updatedYouth = await getYouthRows(sql`youth.id = ANY(${sql.array(youthIds)}::uuid[])`);
  }

  return { program, updatedProgramCycles, removedProgramCycles: [], createdProgramCycles: [], updatedYouth };
}
