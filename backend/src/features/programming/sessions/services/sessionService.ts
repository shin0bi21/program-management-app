import { sql } from '../../../../common/db/client.ts';
import { ConflictError, NotFoundError, InternalServerError, type ConstraintErrors } from '../../../../common/errors.ts';
import { deleteData, saveData, upsertRecord } from '../../../../common/services/dataService.ts';
import { syncSessionHoursDate } from '../../../staff/hours/services/hoursService.ts';
import { getPrograms } from '../../programs/services/programService.ts';
import { lockAssignmentProgram } from '../../programs/services/programCycles/assignmentService.ts';
import { buildSessionFilters, getSessionRows } from './sessionRowQuery.ts';
import { SESSION_STATUS_OPTIONS, SESSION_TYPE_OPTIONS } from './sessionReferenceData.ts';
import { getProgramCycleRowsByKeys } from '../../programs/services/programCycles/programCycleRowQuery.ts';
import type { ProgramCycleKey } from '../../../../contracts/programming/programs/programCycle.schemas.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { Session, SessionReferenceData, SetSessionInput } from '../../../../contracts/programming/sessions/session.schemas.ts';

const SESSION_CONSTRAINTS: ConstraintErrors = {
  uq_program_sessions_program_cycle_title_start: 'A session with this title and start time in this program cycle already exists',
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
 * @example await setSession({ id: sessionId, date: '2030-03-10' }, user) // updates the date and resolves the cycle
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
      let requiredCycleId: string | undefined;

      // 1. Apply an edit to the saved session. For a new session, lock its program and fill in the program's default date and times.
      if (previous) {
        programId = previous.programId;
        const isDateOnlyUpdate = 'date' in input
          && Object.keys(input).every(field => field === 'id' || field === 'date');
        if (isDateOnlyUpdate) {
          if (!previous.movable) throw new ConflictError('Only non-cancelled sessions on future dates can be moved');
          const date = input.date ?? previous.date;
          const [{ today }] = await trx<{ today: string }[]>`SELECT CURRENT_DATE AS today`;
          if (date <= today) throw new ConflictError('Session destination must be after today');
          const { sessionType, title, startTime, endTime, description } = previous;
          fields = { sessionType, title, date, startTime, endTime, description };
        } else {
          requiredCycleId = previous.cycleId;
          fields = {
            sessionType: input.sessionType ?? previous.sessionType,
            title: input.title ?? previous.title,
            date: input.date ?? previous.date,
            startTime: input.startTime ?? previous.startTime,
            endTime: input.endTime ?? previous.endTime,
            description: input.description === undefined ? previous.description : input.description,
          };
        }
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

      // 2. Find and lock the cycle for the date and check the times. A session with recorded data cannot change cycle.
      const cycleId = await resolveSessionCycle(trx, programId, fields.date, requiredCycleId);
      if (fields.endTime <= fields.startTime) throw new ConflictError('End time must be after start time');
      if (previous && previous.cycleId !== cycleId) {
        await assertSessionHasNoCycleHistory(trx, previous.id);
      }

      // 3. Save the session. An edit leaves its cancellation as it was.
      const written = await upsertRecord(trx, 'program_sessions', {
        cycleId,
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
  return { id, updatedProgramCycles: await getUpdatedProgramCycles(user, [session]) };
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
 * Locks the selected assignment or resolves exactly one assignment covering the date.
 * @param trx - Transaction already holding the program lock.
 * @param programId - Program that owns the assignment.
 * @param date - Business date that must fall within the assigned cycle.
 * @param requiredCycleId - Existing assignment for a full edit.
 * @example await resolveSessionCycle(trx, programId, '2030-03-10') // cycle ID covering March 10
 */
async function resolveSessionCycle(trx: typeof sql, programId: string, date: string, requiredCycleId?: string): Promise<string> {
  const selection = requiredCycleId
    ? trx`cycle.id = ${requiredCycleId}`
    : trx`${date}::date BETWEEN cycle.starts_on AND cycle.ends_on`;
  const cycles = await trx<{ id: string; startsOn: string; endsOn: string }[]>`
    SELECT cycle.id, cycle.starts_on, cycle.ends_on
    FROM program_cycle_assignments assignment
    INNER JOIN program_cycles cycle ON cycle.id = assignment.cycle_id
    WHERE assignment.program_id = ${programId} AND ${selection}
    ORDER BY cycle.id
    FOR UPDATE OF cycle, assignment
  `;

  if (requiredCycleId && !cycles.length) throw new NotFoundError('Program cycle not found');
  if (!cycles.length) {
    throw new ConflictError('No assigned cycle covers this session date. Assign a cycle covering this date in Programming settings.');
  }
  if (cycles.length > 1) {
    throw new ConflictError('Multiple assigned cycles cover this session date. Adjust the overlapping cycle dates in Programming settings.');
  }

  const [cycle] = cycles;
  if (date < cycle.startsOn || date > cycle.endsOn) {
    throw new ConflictError('Sessions must fall within the cycle date range');
  }
  return cycle.id;
}

/**
 * Rejects cycle changes when attendance, notes, attachments, or hours already exist.
 * @param trx - Transaction holding the session lock.
 * @param id - Session whose recorded data must stay in its original cycle.
 * @example await assertSessionHasNoCycleHistory(trx, sessionId) // throws 409 for recorded sessions
 */
async function assertSessionHasNoCycleHistory(trx: typeof sql, id: string): Promise<void> {
  const [records] = await trx<{ recorded: boolean }[]>`
    SELECT EXISTS (SELECT 1 FROM attendance_records WHERE session_id = ${id})
      OR EXISTS (SELECT 1 FROM session_notes WHERE session_id = ${id})
      OR EXISTS (SELECT 1 FROM session_attachments WHERE session_id = ${id})
      OR EXISTS (SELECT 1 FROM time_entries WHERE session_id = ${id}) AS recorded
  `;
  if (records.recorded) throw new ConflictError('Sessions with recorded data cannot move to a different cycle');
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
