import { sql, type QuerySql } from '../../../../../common/db/client.ts';
import { ConflictError, InternalServerError, NotFoundError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { transaction } from '../../../../../common/services/dataService.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import { getYouthRows } from '../../../../youth/common/services/youth.service.ts';
import { getProgramCycleRowsByKeys, lockAssignmentProgram } from '../../common/services/programCycles.service.ts';
import type { ProgramEnrollmentYouth, SetProgramEnrollmentsInput } from '../contracts/programEnrollments.schemas.ts';

const ENROLLMENT_CONSTRAINTS: ConstraintErrors = {
  program_enrollments_one_program_per_youth: 'Youth can only be enrolled in one program at a time',
};

/**
 * Lists age-eligible youth available for this enrollment period and retained members.
 * @param programId - Enrollment-based program whose enrollments are being edited.
 * @param cycleId - Assigned cycle that bounds a new enrollment.
 * @param query - Database client or transaction used for the read.
 * @returns Available candidates and retained youth, with date-only birth dates and ages in years.
 * @throws ConflictError when the program does not use enrollment.
 * @example getProgramEnrollmentYouth(programId, cycleId) // excludes conflicting programs
 */
export async function getProgramEnrollmentYouth(programId: string, cycleId: string, query: QuerySql = sql) {
  const ageInYears = query`EXTRACT(YEAR FROM AGE(CURRENT_DATE, profile.date_of_birth))::int`;
  const [programCycle] = await query<Array<{
    enrollmentRequired: boolean;
    minAge: number | null;
    maxAge: number | null;
    startsOn: string;
    endsOn: string;
  }>>`
    SELECT
      program.enrollment_required,
      program.min_age,
      program.max_age,

      cycle.starts_on,
      cycle.ends_on
    FROM program_cycle_assignments assignment
    INNER JOIN programs program ON program.id = assignment.program_id
    INNER JOIN program_cycles cycle ON cycle.id = assignment.cycle_id
    WHERE assignment.program_id = ${programId} AND assignment.cycle_id = ${cycleId}
  `;

  if (!programCycle) throw new NotFoundError('Program cycle not found');
  if (!programCycle.enrollmentRequired) {
    throw new ConflictError('Open attendance programs do not use enrollment');
  }

  // 1. Keep retained members and available candidates for a new enrollment today.
  const enrollmentPeriod = query`daterange(CURRENT_DATE, NULL, '[)')
    * daterange(${programCycle.startsOn}::date, ${programCycle.endsOn}::date, '[]')`;

  return query<ProgramEnrollmentYouth[]>`
    SELECT
      youth.id,
      youth.first_name,
      youth.last_name,

      profile.date_of_birth,

      school.name AS school_name,

      ${ageInYears} AS age,
      COALESCE((
        SELECT json_agg(json_build_object(
          'programId', enrollment.program_id,
          'cycleId', enrollment.cycle_id,
          'withdrawnOn', enrollment.withdrawn_on
        ))
        FROM program_enrollments enrollment
        WHERE enrollment.program_id = ${programId} AND enrollment.cycle_id = ${cycleId}
          AND enrollment.youth_id = youth.id
      ), '[]'::json) AS program_cycles
    FROM users youth
    INNER JOIN youth_profiles profile ON profile.user_id = youth.id
    INNER JOIN user_roles role ON role.id = youth.role_id
    LEFT JOIN schools school ON school.id = profile.school_id
    WHERE role.name = 'youth'
      AND (
        EXISTS (
          SELECT 1
          FROM program_enrollments active_enrollment
          WHERE active_enrollment.program_id = ${programId} AND active_enrollment.cycle_id = ${cycleId}
            AND active_enrollment.youth_id = youth.id
            AND active_enrollment.enrolled_on <= CURRENT_DATE
            AND (
              active_enrollment.withdrawn_on IS NULL
              OR active_enrollment.withdrawn_on > CURRENT_DATE
            )
        )
        OR (
          (${ageInYears} >= ${programCycle.minAge} OR ${programCycle.minAge}::int IS NULL)
          AND (${ageInYears} <= ${programCycle.maxAge} OR ${programCycle.maxAge}::int IS NULL)
          AND NOT EXISTS (
            SELECT 1
            FROM program_enrollments other_enrollment
            WHERE other_enrollment.youth_id = youth.id
              AND other_enrollment.program_id <> ${programId}
              AND other_enrollment.effective_period && (${enrollmentPeriod})
          )
        )
      )
    ORDER BY LOWER(youth.first_name), LOWER(youth.last_name), youth.id
  `;
}

/**
 * Replaces the active enrollments in one transaction, retaining unchanged ones and attendance history.
 * @param programId - Enrollment-based program being managed.
 * @param cycleId - Assigned cycle whose complete set of enrolled youth is submitted.
 * @param data - Complete selected set of youth IDs; an empty set withdraws every current member.
 * @param user - User whose program scope is authorized before resource lookup.
 * @example Keeping an existing youth selected preserves their original enrollment date.
 */
export async function setProgramEnrollments(programId: string, cycleId: string, data: SetProgramEnrollmentsInput, user: SessionUser) {
  // 1. Keep program rules and cycle dates stable.
  return transaction(user.userId, async trx => {
    await lockAssignmentProgram(trx, programId, user);
    await trx`SELECT id FROM program_cycles WHERE id = ${cycleId} FOR NO KEY UPDATE`;

    // 2. Validate against current eligibility, including retained members who have aged out. Locking the selected
    // profiles keeps their birthdates stable; an unknown youth is never eligible.
    await trx`
      SELECT user_id
      FROM youth_profiles
      WHERE user_id = ANY(${trx.array(data.youthIds)}::uuid[])
      ORDER BY user_id
      FOR SHARE
    `;
    const available = await getProgramEnrollmentYouth(programId, cycleId, trx);
    const availableIds = new Set(available.map(profile => profile.id));
    if (data.youthIds.some(id => !availableIds.has(id))) {
      throw new ConflictError('One or more selected youth are no longer eligible to enroll in this program');
    }
    const previous = await trx<{ youthId: string; withdrawnOn: string | null }[]>`
      SELECT youth_id, withdrawn_on
      FROM program_enrollments
      WHERE program_id = ${programId} AND cycle_id = ${cycleId}
      ORDER BY youth_id
      FOR UPDATE
    `;
    const previousByYouth = new Map(previous.map(enrollment => [enrollment.youthId, enrollment]));
    const selectedIds = new Set(data.youthIds);
    const addedIds = data.youthIds.filter(id => {
      const enrollment = previousByYouth.get(id);
      return !enrollment || enrollment.withdrawnOn !== null;
    }).sort();
    const removedIds = previous.filter(enrollment => enrollment.withdrawnOn === null && !selectedIds.has(enrollment.youthId))
      .map(enrollment => enrollment.youthId);

    // 3. Apply only membership differences, keeping retained dates and attendance untouched.
    await trx`
      UPDATE program_enrollments
      SET withdrawn_on = CURRENT_DATE
      WHERE program_id = ${programId} AND cycle_id = ${cycleId}
        AND youth_id = ANY(${trx.array(removedIds)}::uuid[])
    `;
    // Sorted IDs keep row locks in a stable order across concurrent saves.
    if (addedIds.length) {
      await trx`
        INSERT INTO program_enrollments ${trx(addedIds.map(youthId => ({
          programId,
          cycleId,
          youthId,
        })))}
        ON CONFLICT (program_id, cycle_id, youth_id) DO UPDATE SET
          withdrawn_on = NULL,
          enrolled_on = EXCLUDED.enrolled_on
      `;
    }

    // 4. Return the saved cycle row and the changed youth the user may read.
    const [programCycle] = await getProgramCycleRowsByKeys(trx, user, [{ programId, cycleId }]);
    if (!programCycle) throw new InternalServerError('Saved program cycle record is unavailable');
    const changedIds = [...removedIds, ...addedIds];
    return {
      programCycle,
      updatedYouth: user.permissions.includes('read:youth_profiles')
        ? await getYouthRows(trx`youth.id = ANY(${trx.array(changedIds)}::uuid[])`, trx) : [],
    };
  }, ENROLLMENT_CONSTRAINTS);
}
