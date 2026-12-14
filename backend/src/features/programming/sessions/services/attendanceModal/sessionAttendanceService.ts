import { getYouthRows } from '../../../../youth/services/youthRowQuery.ts';
import { transaction } from '../../../../../common/services/dataService.ts';
import { getProgramCycleRowsByKeys } from '../../../programs/services/programCycles/programCycleRowQuery.ts';
import { sql } from '../../../../../common/db/client.ts';
import { ConflictError, NotFoundError, InternalServerError, rethrowConstraintError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import { getSessionRows } from '../sessionRowQuery.ts';
import { buildSessionFilters } from '../sessionRowQuery.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { SetAttendanceInput } from '../../session.schemas.ts';

const SESSION_ATTENDANCE_CONSTRAINTS: ConstraintErrors = {
  attendance_records_youth_id_fkey: {
    status: 404,
    message: 'One or more youth profiles were not found',
  },
};

/**
 * Saves a session roster and returns affected records.
 * @param sessionId - Session to lock and update.
 * @param data - Validated replacement attendance.
 * @param user - User whose session access is checked.
 * @example setSessionAttendance(sessionId, data, user)
 */
export async function setSessionAttendance(
  sessionId: string,
  data: SetAttendanceInput,
  user: AccessTokenPayload,
) {
  return transaction(user.userId, 'setSessionAttendance', async trx => {
    // 1. Lock the session.
    const sessions = await trx<{ id: string; programId: string; cycleId: string; enrollmentRequired: boolean }[]>`
      SELECT
        session.id,
        session.program_id,
        session.cycle_id,

        program.enrollment_required
      FROM program_sessions session
      INNER JOIN programs program ON program.id = session.program_id
      WHERE session.id = ${sessionId}
        AND ${programAccessScope(user, sql`session.program_id`)}
      FOR UPDATE OF session
    `;
    if (!sessions.length) throw new NotFoundError('Session not found');

    // 2. Check the submitted roster and remove omitted attendance.
    const submittedIds = data.records.map(record => record.youthId);
    const previousAttendance = await trx<{ youthId: string }[]>`
      SELECT youth_id
      FROM attendance_records
      WHERE session_id = ${sessionId}
    `;
    const affectedYouthIds = [...new Set([...submittedIds, ...previousAttendance.map(record => record.youthId)])];

    if (!sessions[0].enrollmentRequired) {
      if (data.records.some(record => record.status !== 'present')) {
        throw new ConflictError('Open sessions only record whether a youth attended');
      }

      // The youth foreign key rejects an unknown youth when the attendance is saved.
      await trx`
        DELETE
        FROM attendance_records
        WHERE session_id = ${sessionId}
          AND NOT (youth_id = ANY(${sql.array(submittedIds)}::uuid[]))
      `;
    } else {
      // Use the same eligible-or-recorded membership shown by the roster editor.
      const eligibleYouth = await getSessionRoster(sessionId, trx);
      const eligibleIds = new Set(eligibleYouth.map(youth => youth.youthId));

      for (const record of data.records) {
        if (!eligibleIds.has(record.youthId)) {
          throw new ConflictError('Attendance can only be recorded for youth enrolled in the session program and cycle');
        }
      }

      await trx`
        DELETE
        FROM attendance_records
        WHERE session_id = ${sessionId}
          AND youth_id = ANY(${sql.array([...eligibleIds])}::uuid[])
          AND NOT (youth_id = ANY(${sql.array(submittedIds)}::uuid[]))
      `;
    }

    // 3. Save the submitted attendance.
    if (data.records.length) {
      await trx`
        INSERT INTO attendance_records ${trx(data.records.map(record => ({
          sessionId,
          youthId: record.youthId,
          status: record.status,
          notes: record.notes ?? null,
        })))}
        ON CONFLICT (session_id, youth_id) DO UPDATE SET
          status = EXCLUDED.status,
          notes = EXCLUDED.notes
      `;
    }

    // 4. Return the saved roster and affected rows.
    const [session] = await buildSessionFilters(getSessionRows(user, trx), { ids: [sessionId] }, trx);
    if (!session) throw new InternalServerError('Saved attendance session is unavailable');
    const roster = await getSessionRoster(sessionId, trx);
    const updatedYouth = user.permissions.includes('read:youth_profiles')
      ? await getYouthRows(trx`youth.id = ANY(${trx.array(affectedYouthIds)}::uuid[])`, trx)
      : undefined;
    const updatedProgramCycle = user.permissions.includes('read:programs')
      ? (await getProgramCycleRowsByKeys(trx, user, [sessions[0]]))[0]
      : undefined;
    return { roster, session, updatedYouth, updatedProgramCycle };
  }).catch(error => rethrowConstraintError(error, SESSION_ATTENDANCE_CONSTRAINTS));
}

/**
 * Reads current enrollment eligibility together with preserved attendance history.
 * @param sessionId - Authorized session; a missing session raises 404.
 * @param query - Defaults to the shared client; pass trx to read inside the current write.
 * @example getSessionRoster(sessionId, trx) // includes recorded youth outside the current enrollment window
 */
export async function getSessionRoster(sessionId: string, query = sql) {
  // 1. Check how this session records attendance.
  const sessions = await query<{ enrollmentRequired: boolean }[]>`
    SELECT program.enrollment_required
    FROM program_sessions session
    INNER JOIN programs program ON program.id = session.program_id
    WHERE session.id = ${sessionId}
  `;
  if (!sessions.length) throw new NotFoundError('Session not found');

  // 2. Load the saved roster for open sessions.
  if (!sessions[0].enrollmentRequired) {
    return query`
      SELECT
        youth.id AS youth_id,
        youth.first_name,
        youth.last_name,

        attendance.status,
        attendance.notes
      FROM users youth
      INNER JOIN attendance_records attendance ON attendance.youth_id = youth.id
      WHERE attendance.session_id = ${sessionId}
      ORDER BY youth.first_name, youth.last_name
    `;
  }

  // 3. Include eligible youth and previously recorded attendees.
  return query`
    SELECT
      youth.id AS youth_id,
      youth.first_name,
      youth.last_name,

      attendance.status,
      attendance.notes
    FROM program_sessions session
    INNER JOIN LATERAL (
      SELECT enrollment.youth_id
      FROM program_enrollments enrollment
      WHERE enrollment.program_id = session.program_id AND enrollment.cycle_id = session.cycle_id
        AND enrollment.enrolled_on <= session.date
        AND (
          enrollment.withdrawn_on IS NULL
          OR enrollment.withdrawn_on > session.date
        )
      UNION
      SELECT recorded_attendance.youth_id
      FROM attendance_records recorded_attendance
      WHERE recorded_attendance.session_id = session.id
    ) roster ON TRUE
    INNER JOIN users youth ON youth.id = roster.youth_id
    LEFT JOIN attendance_records attendance
      ON attendance.session_id = session.id
      AND attendance.youth_id = roster.youth_id
    WHERE session.id = ${sessionId}
    ORDER BY youth.first_name, youth.last_name
  `;
}
