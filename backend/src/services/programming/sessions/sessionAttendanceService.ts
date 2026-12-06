import crypto from 'crypto';
import { getYouthRows } from '../../youth/youthRowQuery';
import { audit } from '../../shared/auditService';
import { getProgramCycleRowsByKeys } from '../programCycles/programCycleRowQuery';
import { asTransactionSql, sql } from '../../../db/client';
import { ConflictError, NotFoundError, InternalServerError } from '../../../errors';
import { assertSessionAccess, programAccessPredicate } from '../../../policies/programAccessPolicy';
import { getSessionRows } from './sessionRowQuery';
import { buildSessionFilters } from './sessionRowFilters';
import type { AccessTokenPayload } from '../../../types/auth';
import type { SetAttendanceInput } from '../../../validation/programmingSchemas';

/** Attendance fields recorded in audit snapshots. */
interface AttendanceAuditRow {
  id: string;
  youthId: string;
  status: string;
  notes: string | null;
}

/**
 * Loads eligible and previously recorded attendees within the user's session scope.
 * @param sessionId - Session whose roster is needed.
 * @param user - User whose program access is enforced; callers enforce route permissions.
 * @example getSessionRoster(sessionId, user) // includes saved attendees after a date move
 */
export async function getSessionRoster(sessionId: string, user: AccessTokenPayload) {
  // 1. Check access to the session.
  await assertSessionAccess(user, sessionId);
  return readSessionRoster(sessionId);
}

/**
 * Saves a session roster, audits each added, changed, or removed attendance record, and returns affected records.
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
  // 1. Check access to the session.
  await assertSessionAccess(user, sessionId);

  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();

    // 2. Lock the session.
    const sessions = await trx<{ id: string; programId: string; cycleId: string; enrollmentRequired: boolean }[]>`
      SELECT
        session.id,
        session.program_id,
        session.cycle_id,

        program.enrollment_required
      FROM program_sessions session
      INNER JOIN programs program ON program.id = session.program_id
      WHERE session.id = ${sessionId}
        AND ${programAccessPredicate(user, sql`session.program_id`)}
      FOR UPDATE OF session
    `;
    if (!sessions.length) throw new NotFoundError('Session not found');

    // 3. Check the submitted roster and remove omitted attendance.
    const submittedIds = data.records.map(record => record.youthId);
    const previousAttendance = await trx<AttendanceAuditRow[]>`
      SELECT id, youth_id, status, notes
      FROM attendance_records
      WHERE session_id = ${sessionId}
    `;
    let removed: AttendanceAuditRow[];
    const affectedYouthIds = [...new Set([...submittedIds, ...previousAttendance.map(record => record.youthId)])];

    if (!sessions[0].enrollmentRequired) {
      if (data.records.some(record => record.status !== 'present')) {
        throw new ConflictError('Open sessions only record whether a youth attended');
      }

      const profiles = submittedIds.length
        ? await trx<{ id: string }[]>`
            SELECT user_id AS id
            FROM youth_profiles
            WHERE user_id = ANY(${sql.array(submittedIds)}::uuid[])
          `
        : [];
      if (profiles.length !== submittedIds.length) {
        throw new NotFoundError('One or more youth profiles were not found');
      }

      removed = await trx<AttendanceAuditRow[]>`
        DELETE
        FROM attendance_records
        WHERE session_id = ${sessionId}
          AND NOT (youth_id = ANY(${sql.array(submittedIds)}::uuid[]))
        RETURNING id, youth_id, status, notes
      `;
    } else {
      // Use the same eligible-or-recorded membership shown by the roster editor.
      const eligibleYouth = await readSessionRoster(sessionId, trx);
      const eligibleIds = new Set(eligibleYouth.map(youth => youth.youthId));

      for (const record of data.records) {
        if (!eligibleIds.has(record.youthId)) {
          throw new ConflictError('Attendance can only be recorded for youth enrolled in the session program and cycle');
        }
      }

      removed = await trx<AttendanceAuditRow[]>`
        DELETE
        FROM attendance_records
        WHERE session_id = ${sessionId}
          AND youth_id = ANY(${sql.array([...eligibleIds])}::uuid[])
          AND NOT (youth_id = ANY(${sql.array(submittedIds)}::uuid[]))
        RETURNING id, youth_id, status, notes
      `;
    }
    for (const record of removed) {
      await audit(trx, user.userId, transactionId, 'attendance_records', record.id, 'DELETE', { ...record }, null);
    }

    // 4. Save and audit the submitted attendance that changed.
    const previousByYouth = new Map(previousAttendance.map(record => [record.youthId, record]));
    for (const record of data.records) {
      const [saved] = await trx<AttendanceAuditRow[]>`
        INSERT INTO attendance_records (
          session_id, youth_id, status, notes, marked_at, marked_by
        )
        VALUES (
          ${sessionId}, ${record.youthId}, ${record.status}, ${record.notes ?? null}, NOW(), ${user.userId}
        )
        ON CONFLICT (session_id, youth_id) DO UPDATE SET
          status = EXCLUDED.status,
          notes = EXCLUDED.notes,
          marked_at = NOW(),
          marked_by = EXCLUDED.marked_by,
          updated_at = NOW()
        RETURNING id, youth_id, status, notes
      `;
      const previous = previousByYouth.get(record.youthId);
      if (previous && previous.status === saved.status && previous.notes === saved.notes) continue;
      await audit(trx, user.userId, transactionId, 'attendance_records', saved.id, previous ? 'UPDATE' : 'INSERT',
        previous ? { ...previous } : null, { ...saved });
    }

    // 5. Return the saved roster and affected rows.
    const [session] = await buildSessionFilters(getSessionRows(user, trx), { ids: [sessionId] }, trx);
    if (!session) throw new InternalServerError('Saved attendance session is unavailable');
    const roster = await readSessionRoster(sessionId, trx);
    const updatedYouth = user.permissions.includes('read:youth_profiles')
      ? await getYouthRows(trx`youth.id = ANY(${trx.array(affectedYouthIds)}::uuid[])`, trx)
      : undefined;
    const updatedProgramCycle = user.permissions.includes('read:programs')
      ? (await getProgramCycleRowsByKeys(trx, user, [sessions[0]]))[0]
      : undefined;
    return { roster, session, updatedYouth, updatedProgramCycle };
  });
}

/**
 * Reads current enrollment eligibility together with preserved attendance history.
 * @param sessionId - Authorized session; a missing session raises 404.
 * @param query - Defaults to the shared client; pass trx to read inside the current write.
 * @example readSessionRoster(sessionId, trx) // includes recorded youth outside the current enrollment window
 */
async function readSessionRoster(sessionId: string, query = sql) {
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
