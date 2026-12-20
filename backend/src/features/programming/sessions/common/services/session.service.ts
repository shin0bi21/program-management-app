import type { PendingQuery } from 'postgres';
import { sql } from '../../../../../common/db/client.ts';
import { ConflictError, InternalServerError, NotFoundError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import { deleteData, saveData, upsertRecord } from '../../../../../common/services/dataService.ts';
import { referenceLabel } from '../../../../../common/services/referenceOptions.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { normalizeSearch } from '../../../../../common/utils/normalizeSearch.ts';
import type { ProgramCycleKey } from '../../../programs/contracts/programCycle.schemas.ts';
import { lockAssignmentProgram } from '../../../programs/services/programCycles/assignmentService.ts';
import { getProgramCycleRowsByKeys } from '../../../programs/services/programCycles/programCycleRowQuery.ts';
import { getPrograms } from '../../../programs/services/programService.ts';
import {
  SESSION_STATUS_OPTIONS,
  SESSION_TYPE_OPTIONS,
  type Session,
  type SessionFilters,
  type SessionReferenceData,
  type SetSessionInput,
} from '../contracts/session.schemas.ts';

const SESSION_CONSTRAINTS: ConstraintErrors = {
  uq_program_sessions_program_title_start: 'A session with this title, date, and start time in this program already exists',
  attendance_records_session_id_fkey: 'Session cannot be deleted because attendance has been recorded',
  session_notes_session_id_fkey: 'Session cannot be deleted because session notes have been recorded',
  session_attachments_session_id_fkey: 'Session cannot be deleted because attachments have been added',
};

/** Places a session as cancelled, completed before today, or upcoming. */
const sessionStatus = sql`
  CASE
    WHEN session.cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN session.date < CURRENT_DATE THEN 'completed'
    ELSE 'upcoming'
  END
`;
const statusLabel = referenceLabel(SESSION_STATUS_OPTIONS, sessionStatus);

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

type ProgramSchedule = Pick<SessionReferenceData['programs'][number], 'defaultStartTime' | 'defaultEndTime' | 'nextSessionDate'>;
type SessionFields = Pick<Session, 'title' | 'date' | 'startTime' | 'endTime' | 'sessionType' | 'description'>;

interface SessionRowFilters extends Partial<SessionFilters> {
  start?: string;
  end?: string;
  ids?: readonly string[];
}

/**
 * Builds rows for table and calendar items.
 * @param user - User requesting the rows.
 * @param query - Database client; pass trx inside a transaction.
 * @example getSessionRows(user, trx)
 */
export function getSessionRows(
  user: AccessTokenPayload,
  query = sql,
) {
  return query<Session[]>`
    SELECT
      session.id,
      session.title,
      session.date,
      to_char(session.start_time, 'HH24:MI') AS start_time,
      to_char(session.end_time, 'HH24:MI') AS end_time,
      session.session_type,
      session.cancelled_at,
      session.description,

      cycle.id AS cycle_id,
      cycle.title AS cycle,

      program.id AS program_id,
      program.title AS program,
      program.enrollment_required,

      ${sessionStatus} AS status,
      ${statusLabel} AS status_label
    FROM program_sessions session
    LEFT JOIN LATERAL (
      SELECT id, title
      FROM program_cycles
      WHERE session.date BETWEEN starts_on AND ends_on
      ORDER BY starts_on DESC, id
      LIMIT 1
    ) cycle ON TRUE
    INNER JOIN programs program ON program.id = session.program_id
    WHERE ${programAccessScope(user, query`session.program_id`)}
  `;
}

/**
 * Builds filters for table and calendar items.
 * @param rowsQuery - Unexecuted, access-scoped session rows.
 * @param filterValues - Validated session filters; date bounds must be supplied together.
 * @param query - Defaults to the shared client; pass trx to join an existing transaction.
 * @returns A composable filtered query without ordering or pagination.
 * @example buildSessionFilters(getSessionRows(user), { ids: [sessionId] }) // only that accessible session
 */
export function buildSessionFilters(
  rowsQuery: PendingQuery<Session[]>,
  filterValues: SessionRowFilters,
  query = sql,
) {
  // 1. Collect restrictions without changing the source rows or access scope.
  const filters = [];
  if (filterValues.ids !== undefined) {
    filters.push(query`session.id = ANY(${query.array([...filterValues.ids])}::uuid[])`);
  }
  if (filterValues.start && filterValues.end) {
    filters.push(query`
      session.date BETWEEN ${filterValues.start}::date AND ${filterValues.end}::date
    `);
  }
  if (filterValues.programIds?.length) {
    filters.push(query`session.program_id = ANY(${query.array(filterValues.programIds)}::uuid[])`);
  }
  if (filterValues.cycleIds?.length) {
    filters.push(query`EXISTS (
      SELECT 1
      FROM program_cycles selected_cycle
      WHERE selected_cycle.id = ANY(${query.array(filterValues.cycleIds)}::uuid[])
        AND session.date BETWEEN selected_cycle.starts_on AND selected_cycle.ends_on
    )`);
  }
  if (filterValues.sessionTypes?.length) {
    filters.push(query`session.session_type = ANY(${query.array(filterValues.sessionTypes)}::session_type[])`);
  }
  if (filterValues.statuses?.length) {
    filters.push(query`session.status = ANY(${query.array(filterValues.statuses)}::text[])`);
  }
  if (filterValues.search) {
    const search = normalizeSearch(filterValues.search);
    filters.push(query`(
      COALESCE(session.title, '') ILIKE ${search} ESCAPE '\\'
      OR COALESCE(session.description, '') ILIKE ${search} ESCAPE '\\'
      OR session.cycle ILIKE ${search} ESCAPE '\\'
      OR session.program ILIKE ${search} ESCAPE '\\'
      OR session.session_type::text ILIKE ${search} ESCAPE '\\'
    )`);
  }

  // 2. Combine selected filters and return the composable query.
  let appliedFilters = query`TRUE`;
  for (const filter of filters) {
    appliedFilters = query`
      ${appliedFilters}
      AND ${filter}
    `;
  }

  return query<Session[]>`
    SELECT session.*
    FROM (${rowsQuery}) session
    WHERE ${appliedFilters}
  `;
}

/**
 * Requires the session to exist and rejects youth outside its enrollment window or open-session attendance.
 * @param trx - Transaction owning the note or attachment write.
 * @param sessionId - Session receiving the youth links.
 * @param youthIds - Distinct youth IDs to check; an empty list still checks that the session exists.
 * @param conflictMessage - 409 message when one or more youth are ineligible for the session.
 * @param options.lockSession - Hold the session row lock when creating a child record before its own row exists.
 * @example await assertSessionRosterYouth(trx, sessionId, [], 'Ineligible youth', { lockSession: true })
 */
export async function assertSessionRosterYouth(
  trx: typeof sql,
  sessionId: string,
  youthIds: string[],
  conflictMessage: string,
  { lockSession = false }: { lockSession?: boolean } = {},
): Promise<void> {
  // 1. Lock the session when requested before creating a child record.
  const [session] = await trx<{ id: string }[]>`
    SELECT id
    FROM program_sessions
    WHERE id = ${sessionId}
    ${lockSession ? trx`FOR UPDATE` : trx``}
  `;
  if (!session) throw new NotFoundError('Session not found');
  if (!youthIds.length) return;

  // 2. Use the same roster rule as the database link constraints.
  const eligible = await trx<{ youthId: string }[]>`
    SELECT youth_id
    FROM UNNEST(${trx.array(youthIds)}::uuid[]) AS requested(youth_id)
    WHERE session_has_roster_youth(${sessionId}, youth_id)
  `;
  if (eligible.length !== youthIds.length) {
    throw new ConflictError(conflictMessage);
  }
}

/**
 * Replaces the youth linked to an existing session note or attachment, checking only newly added youth against the roster.
 * @param trx - Transaction owning the note or attachment update.
 * @param link - Target link table, parent foreign-key column, and record ID.
 * @param sessionId - Session whose roster validates newly added youth.
 * @param previousYouthIds - Youth currently linked to the record.
 * @param nextYouthIds - Complete desired set of linked youth IDs.
 * @param conflictMessage - 409 message when a newly added youth is not eligible for the session.
 * @example await syncSessionYouthLinks(trx, { table: 'session_note_has_youth', parentColumn: 'note_id', parentId }, sessionId, previousIds, nextIds, '...')
 */
export async function syncSessionYouthLinks(
  trx: typeof sql,
  link: { table: 'session_note_has_youth' | 'session_attachment_has_youth'; parentColumn: 'note_id' | 'attachment_id'; parentId: string },
  sessionId: string,
  previousYouthIds: readonly string[],
  nextYouthIds: string[],
  conflictMessage: string,
): Promise<void> {
  const existing = new Set(previousYouthIds);
  const addedYouth = nextYouthIds.filter(youthId => !existing.has(youthId));
  await assertSessionRosterYouth(trx, sessionId, addedYouth, conflictMessage);

  await trx`
    DELETE FROM ${trx(link.table)}
    WHERE ${trx(link.parentColumn)} = ${link.parentId}
      AND NOT (youth_id = ANY(${trx.array(nextYouthIds)}::uuid[]))
  `;
  if (addedYouth.length) {
    await trx`
      INSERT INTO ${trx(link.table)} ${trx(addedYouth.map(youthId => ({
        [link.parentColumn]: link.parentId,
        youth_id: youthId,
      })))}
    `;
  }
}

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

/**
 * Creates a session or saves changes to an existing session.
 * @param input - Program ID and fields for creation, or an existing session ID and changes.
 * @param user - User whose access is checked and whose ID is recorded on the write.
 * @returns The saved session in the same shape as the session list.
 * @example await setSession({ id: sessionId, date: '2030-03-10' }, user) // moves the session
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
      return upsertRecord(trx, 'program_sessions', {
        sessionType: fields.sessionType,
        title: fields.title,
        date: fields.date,
        startTime: fields.startTime,
        endTime: fields.endTime,
        description: fields.description,
      }, { id, createOnly: { programId } });
    },
  });
}

/**
 * Deletes an accessible session when it has no attendance, notes, or attachments; dependencies are 409.
 * @param id - Required session to delete.
 * @param user - User whose session access and response scope are enforced.
 * @example await deleteSession(sessionId, user) // removes an unrecorded session and returns { id: sessionId, updatedProgramCycles }
 */
export async function deleteSession(id: string, user: AccessTokenPayload) {
  // 1. Delete the session. The database rejects this while it has attendance, notes, or attachments.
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
