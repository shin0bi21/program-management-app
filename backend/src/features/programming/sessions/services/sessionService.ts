import { sql } from '../../../../common/db/client.ts';
import { ConflictError, NotFoundError, InternalServerError, type ConstraintErrors } from '../../../../common/errors.ts';
import { deleteData, saveData, upsertRecord } from '../../../../common/services/dataService.ts';
import { syncSessionHoursDate } from '../../../staff/hours/services/hoursService.ts';
import { getPrograms } from '../../programs/services/programService.ts';
import { lockAssignmentProgram } from '../../programs/services/programCycles/assignmentService.ts';
import { buildSessionFilters, getSessionRows } from './sessionRowQuery.ts';
import { SESSION_STATUS_OPTIONS, SESSION_TYPE_OPTIONS } from './sessionReferenceData.ts';
import { getProgramCycleRowsByKeys } from '../../programs/services/programCycles/programCycleRowQuery.ts';
import type { ProgramCycleKey } from '../../programs/contracts/programCycle.schemas.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { Session, SessionReferenceData, SetSessionInput } from '../contracts/session.schemas.ts';

const SESSION_CONSTRAINTS: ConstraintErrors = {
  uq_program_sessions_program_title_start: 'A session with this title, date, and start time in this program already exists',
  attendance_records_session_id_fkey: 'Session cannot be deleted because attendance has been recorded',
  session_notes_session_id_fkey: 'Session cannot be deleted because session notes have been recorded',
  session_attachments_session_id_fkey: 'Session cannot be deleted because attachments have been added',
  time_entries_session_id_fkey: 'Session cannot be deleted because hours have been logged',
};

type ProgramSchedule = Pick<SessionReferenceData['programs'][number], 'defaultStartTime' | 'defaultEndTime' | 'nextSessionDate'>;

/** Computes the next configured session date using the database's date and clock. */
const nextSessionDate = sql`(
  SELECT CURRENT_DATE + days_until_default
    + CASE WHEN days_until_default = 0 AND LOCALTIME >= program.default_start_time::time THEN 7 ELSE 0 END
  FROM (
    SELECT (
      array_position(ARRAY['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], program.default_day_of_week)
      - 1 - EXTRACT(DOW FROM CURRENT_DATE)::integer + 7
    ) % 7 AS days_until_default
  ) schedule
)`;

/**
 * Lists the programs the user can schedule with their next default dates, session types, and statuses.
 * @param user - User whose program assignments and role scope the program choices.
 * @example await getSessionReferenceData(staffUser) // assigned programs, all session types, and statuses
 */
export async function getSessionReferenceData(user: AccessTokenPayload) {
  const assignedOnly = true;
  const programs = await sql<SessionReferenceData['programs']>`
    SELECT program.*, ${nextSessionDate} AS next_session_date
    FROM (${getPrograms(user, assignedOnly)}) program
    ORDER BY program.title ASC
  `;

  return { programs, sessionTypes: SESSION_TYPE_OPTIONS, statuses: SESSION_STATUS_OPTIONS };
}

type SessionFields = Pick<Session, 'title' | 'date' | 'startTime' | 'endTime' | 'sessionType' | 'description'>;

/**
 * Creates a session or saves changes to an existing session, including the work date of linked hours.
 * @param input - Program ID and fields for creation, or an existing session ID and changes.
 * @param user - User whose access is checked and whose ID is recorded on the write.
 * @returns The saved session in the same shape as the session list.
 * @example await setSession({ id: sessionId, date: '2030-03-10' }, user) // moves the session and its logged hours
 */
export async function setSession(input: SetSessionInput & { id?: string }, user: AccessTokenPayload): Promise<Session> {
  const { id } = input;

  return saveData({
    table: 'program_sessions',
    userId: user.userId,
    id,
    notFound: 'Session not found',
    constraints: SESSION_CONSTRAINTS,
    lock: (trx, sessionId) => lockSession(trx, sessionId, user),
    read: (trx, sessionId) => buildSessionFilters(getSessionRows(user, trx), { ids: [sessionId] }, trx),
    write: async (trx, previous) => {
      let programId: string;
      let fields: SessionFields;

      // 1. Apply an edit to the saved session. For a new session, lock its program and fill in the program's default date and times.
      if (previous) {
        programId = previous.programId;
        fields = {
          sessionType: input.sessionType ?? previous.sessionType,
          title: input.title ?? previous.title,
          date: input.date ?? previous.date,
          startTime: input.startTime ?? previous.startTime,
          endTime: input.endTime ?? previous.endTime,
          description: input.description === undefined ? previous.description : input.description,
        };
      } else if ('programId' in input) {
        programId = input.programId;
        await lockAssignmentProgram(trx, programId, user);

        const schedule = await getProgramSchedule(programId, trx);
        const date = input.date ?? schedule.nextSessionDate;
        const startTime = input.startTime ?? schedule.defaultStartTime;
        const endTime = input.endTime ?? schedule.defaultEndTime;
        if (!date || !startTime || !endTime) {
          throw new ConflictError('Enter a session date, start time, and end time for a program without schedule defaults');
        }

        fields = {
          sessionType: input.sessionType,
          title: input.title,
          date,
          startTime,
          endTime,
          description: input.description ?? null,
        };
      } else {
        throw new NotFoundError('Session not found');
      }

      // 2. Check the final clock times.
      if (fields.endTime <= fields.startTime) throw new ConflictError('End time must be after start time');

      // 3. Save the session. An edit leaves its cancellation as it was.
      const written = await upsertRecord(trx, 'program_sessions', {
        sessionType: fields.sessionType,
        title: fields.title,
        date: fields.date,
        startTime: fields.startTime,
        endTime: fields.endTime,
        description: fields.description,
      }, { id, createOnly: { programId } });

      // 4. Move linked hours to the saved session date before committing.
      if (previous && written[0] && fields.date !== previous.date) {
        await syncSessionHoursDate(trx, written[0].id, fields.date);
      }
      return written;
    },
  });
}

/**
 * Deletes an accessible session without attendance, notes, attachments, or logged hours; dependencies are 409.
 * @param id - Required session to delete.
 * @param user - User whose session access and response scope are enforced.
 * @example await deleteSession(sessionId, user) // removes an unrecorded session and returns { id: sessionId, updatedProgramCycles }
 */
export async function deleteSession(id: string, user: AccessTokenPayload) {
  // 1. Delete the session. The database rejects this while it has attendance, notes, attachments, or hours.
  const session = await deleteData({
    table: 'program_sessions',
    userId: user.userId,
    id,
    notFound: 'Session not found',
    constraints: SESSION_CONSTRAINTS,
    lock: (trx, sessionId) => lockSession(trx, sessionId, user),
    read: (trx, sessionId) => buildSessionFilters(getSessionRows(user, trx), { ids: [sessionId] }, trx),
  });

  // 2. Return the deleted session's ID with its refreshed cycle row.
  const keys = session.cycleId ? [{ programId: session.programId, cycleId: session.cycleId }] : [];
  return { id, updatedProgramCycles: await getUpdatedProgramCycles(user, keys) };
}

/**
 * Returns program clock defaults and the next default date; missing configuration is 500.
 * @param programId - Program whose defaults and current date/time are needed.
 * @param query - Defaults to the shared client; pass trx to join an existing transaction.
 * @example await getProgramSchedule(programId, trx) // nextSessionDate is next Tuesday if today's default start has passed
 */
async function getProgramSchedule(programId: string, query = sql): Promise<ProgramSchedule> {
  const [schedule] = await query<ProgramSchedule[]>`
    SELECT
      to_char(program.default_start_time, 'HH24:MI') AS default_start_time,
      to_char(program.default_end_time, 'HH24:MI') AS default_end_time,
      ${nextSessionDate} AS next_session_date
    FROM programs program
    WHERE program.id = ${programId}
  `;
  if (!schedule) throw new InternalServerError('Required program schedule is unavailable');

  return schedule;
}

/**
 * Returns affected cycle rows when the user can read programs; otherwise returns undefined.
 * @param user - User whose read permission and row scope apply.
 * @param keys - Program-cycle pairs affected by the session operation.
 * @param query - Defaults to the shared client; pass trx to join an existing transaction.
 * @example getUpdatedProgramCycles(sessionOnlyWriter, [{ programId, cycleId }], trx) // undefined without read:programs
 */
function getUpdatedProgramCycles(user: AccessTokenPayload, keys: ProgramCycleKey[], query = sql) {
  // 1. Load affected cycle rows only when the user can read programs.
  return user.permissions.includes('read:programs')
    ? getProgramCycleRowsByKeys(query, user, keys)
    : undefined;
}

/**
 * Locks the session's program, then the session, the same order every session write uses.
 * A missing session locks nothing, so saveData's read reports it as 404; a program the user cannot access is 404.
 * @example await lockSession(trx, sessionId, user)
 */
async function lockSession(trx: typeof sql, id: string, user: AccessTokenPayload): Promise<void> {
  const [session] = await trx<{ programId: string }[]>`
    SELECT program_id
    FROM program_sessions
    WHERE id = ${id}
  `;
  if (!session) return;

  await lockAssignmentProgram(trx, session.programId, user);
  await trx`SELECT id FROM program_sessions WHERE id = ${id} FOR UPDATE`;
}
