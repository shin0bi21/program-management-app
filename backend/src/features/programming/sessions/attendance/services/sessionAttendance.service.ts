import { sql, type QuerySql } from '../../../../../common/db/client.ts';
import { ConflictError, InternalServerError, NotFoundError } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import { transaction } from '../../../../../common/services/dataService.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { getYouthRows } from '../../../../youth/common/services/youth.service.ts';
import { getProgramCycleRowsByKeys } from '../../../programs/common/services/programCycles.service.ts';
import { buildSessionFilters, getSessionRows } from '../../common/services/session.service.ts';
import type { SessionRosterMember, SetSessionAttendanceInput } from '../contracts/sessionAttendance.schemas.ts';

/**
 * Saves a session roster and returns affected records.
 * @param sessionId - Session to lock and update.
 * @param data - Validated replacement attendance.
 * @param user - User whose session access is checked.
 * @example setSessionAttendance(sessionId, data, user)
 */
export async function setSessionAttendance(
  sessionId: string,
  data: SetSessionAttendanceInput,
  user: AccessTokenPayload,
) {
  return transaction(user.userId, async trx => {
    // 1. Lock the session.
    const [lockedSession] = await trx<{ enrollmentRequired: boolean }[]>`
      SELECT program.enrollment_required
      FROM program_sessions session
      INNER JOIN programs program ON program.id = session.program_id
      WHERE session.id = ${sessionId}
        AND ${programAccessScope(user, sql`session.program_id`)}
      FOR UPDATE OF session
    `;
    if (!lockedSession) throw new NotFoundError('Session not found');

    // 2. Check the submitted roster and remove omitted attendance.
    const submittedIds = data.records.map(record => record.youthId);
    const previousAttendance = await trx<{ youthId: string }[]>`
      SELECT youth_id
      FROM attendance_records
      WHERE session_id = ${sessionId}
    `;
    const affectedYouthIds = [...new Set([...submittedIds, ...previousAttendance.map(record => record.youthId)])];

    if (!lockedSession.enrollmentRequired) {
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
      const eligibleYouth = await getSessionRoster(sessionId, trx, true);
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
    const roster = await getSessionRoster(sessionId, trx, lockedSession.enrollmentRequired);
    const updatedYouth = user.permissions.includes('read:youth_profiles')
      ? await getYouthRows(trx`youth.id = ANY(${trx.array(affectedYouthIds)}::uuid[])`, trx)
      : undefined;
    const updatedProgramCycle = user.permissions.includes('read:programs') && session.cycleId
      ? (await getProgramCycleRowsByKeys(trx, user, [{ programId: session.programId, cycleId: session.cycleId }]))[0]
      : undefined;
    return { roster, session, updatedYouth, updatedProgramCycle };
  });
}

/**
 * Reads current enrollment eligibility together with preserved attendance history.
 * @param sessionId - Authorized session; a missing session raises 404.
 * @param query - Defaults to the shared client; pass trx to read inside the current write.
 * @param knownEnrollmentRequired - Already-verified enrollment flag from a locked session read.
 * @example getSessionRoster(sessionId, trx) // includes recorded youth outside the current enrollment window
 */
export async function getSessionRoster(
  sessionId: string,
  query: QuerySql = sql,
  knownEnrollmentRequired?: boolean,
) {
  // 1. Check how this session records attendance when the caller has not already loaded it.
  let enrollmentRequired = knownEnrollmentRequired;
  if (enrollmentRequired === undefined) {
    const [session] = await query<{ enrollmentRequired: boolean }[]>`
      SELECT program.enrollment_required
      FROM program_sessions session
      INNER JOIN programs program ON program.id = session.program_id
      WHERE session.id = ${sessionId}
    `;
    if (!session) throw new NotFoundError('Session not found');
    enrollmentRequired = session.enrollmentRequired;
  }

  // 2. Load the saved roster for open sessions.
  if (!enrollmentRequired) {
    return query<SessionRosterMember[]>`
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
  return query<SessionRosterMember[]>`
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
      WHERE enrollment.program_id = session.program_id
        AND enrollment.effective_period @> session.date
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
