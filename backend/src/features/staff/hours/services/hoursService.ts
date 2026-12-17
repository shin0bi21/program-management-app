import { sql } from '../../../../common/db/client.ts';
import { deleteData, saveData, upsertRecord } from '../../../../common/services/dataService.ts';
import { ConflictError, NotFoundError, createValidationError } from '../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import { hoursRecordSchema } from '../../../../contracts/staff/hours/hours.schemas.ts';
import { staffWriteScope } from '../../../../common/policies/staff.policies.ts';
import type { SessionRow } from '../../../programming/sessions/services/sessionRowQuery.ts';
import {
  getHoursRows,
  type HoursRow,
} from './hoursRowQuery.ts';
import {
  HOURS_CATEGORY_OPTIONS,
  HOURS_ITEM_TYPE_OPTIONS,
} from './hoursReferenceData.ts';
import { assertStaffActive } from '../../staffChecks.ts';

/**
 * Lists the supported hours categories and sources.
 * @example getHoursReferenceData() // categories and types
 */
export function getHoursReferenceData() {
  // 1. Return the supported choices.
  return { categories: HOURS_CATEGORY_OPTIONS, types: HOURS_ITEM_TYPE_OPTIONS };
}

/**
 * Saves an hours entry and returns the complete row.
 * @param input - Creation fields, or an existing ID and changes. Omitted edit fields retain stored values.
 * @param user - User whose access to the current and requested staff members is enforced; another staff member's entry is 404.
 * @example await setHours({ id, date: '2030-03-10' }, user) // moves an existing entry
 */
export async function setHours(input: Partial<HoursRow>, user: AccessTokenPayload): Promise<HoursRow> {
  return saveData({
    table: 'time_entries',
    userId: user.userId,
    id: input.id,
    notFound: 'Logged hours not found',
    read: (trx, id) => getHoursRows(user, trx`
      entry.id = ${id} AND ${staffWriteScope(user, 'write:hours', trx`entry.staff_id`)}
    `, trx),
    write: async (trx, previous) => {
      // 1. Merge an edit into the locked entry, so a concurrent edit cannot erase omitted fields.
      const record = previous ? mergeHoursEdit(input, previous) : validateHoursRecord(input);
      await assertStaffActive(record.staffId, trx);
      const scope = await resolveHoursScope(record, trx);

      // 2. Resolve the final program, category, work date and cycle.
      const programId = record.type === 'regular' ? record.programId : scope.programId;
      const category = record.type === 'regular' ? record.category : scope.category;
      const date = record.type === 'session' ? scope.date : record.date;
      if (previous && record.type === 'session' && input.date !== undefined && input.date !== date) {
        throw new ConflictError('Session time must stay on the session date');
      }

      const cycleId = await resolveCycleForDate(date, programId, trx);

      // 3. Save the entry.
      return upsertRecord(trx, 'time_entries', {
        staffId: record.staffId,
        programId,
        cycleId,
        category,
        sessionId: scope.sessionId,
        ...(record.type === 'session' ? { taskId: null } : {}),
        date,
        hours: record.hours,
        note: record.note,
      }, { id: input.id });
    },
  });
}

/**
 * Moves linked hours to the saved session date inside the session save.
 * @param trx - Transaction holding the lock on the rescheduled session.
 * @param sessionId - Session whose logged hours follow the new date.
 * @param date - Saved session date within its assigned cycle.
 * @example await syncSessionHoursDate(trx, sessionId, '2030-03-10')
 */
export async function syncSessionHoursDate(
  trx: typeof sql,
  sessionId: SessionRow['id'],
  date: SessionRow['date'],
): Promise<void> {
  await trx`
    UPDATE time_entries
    SET date = ${date}
    WHERE session_id = ${sessionId} AND date <> ${date}::date
  `;
}

/**
 * Deletes an accessible hours entry.
 * @param id - Entry to delete.
 * @param user - User whose write access is enforced; another staff member's entry is 404.
 * @example deleteHours(id, user) // deletion result
 */
export async function deleteHours(id: HoursRow['id'], user: AccessTokenPayload) {
  await deleteData({
    table: 'time_entries',
    userId: user.userId,
    id,
    notFound: 'Logged hours not found',
    read: (trx, entryId) => getHoursRows(user, trx`
      entry.id = ${entryId} AND ${staffWriteScope(user, 'write:hours', trx`entry.staff_id`)}
    `, trx),
  });
  return { message: 'Logged hours deleted' };
}

/**
 * Applies requested changes and validates the complete record for its effective source.
 * @param input - Validated edit fields.
 * @param existing - Saved entry fields used when the edit omits them.
 * @example mergeHoursEdit({ id, note: 'Updated' }, existing) // keeps the saved source and work date
 */
function mergeHoursEdit({ id: _id, date, ...changes }: Partial<HoursRow>, existing: HoursRow) {
  const existingSource = existing.sessionId ? 'session' : 'regular';

  const source = changes.type ?? existingSource;
  const fields = {
    staffId: existing.staffId,
    hours: existing.hours,
    note: existing.note,
    ...changes,
    type: source,
  };
  const workDate = date ?? existing.date;
  const sameSource = source === existingSource;

  let draft: unknown;

  switch (source) {
    case 'regular':
      draft = {
        ...fields,
        date: workDate,
        programId: changes.programId !== undefined ? changes.programId : existing.programId,
        category: changes.category ?? (sameSource ? existing.category : undefined),
      };
      break;
    case 'session':
      draft = { ...fields, sessionId: changes.sessionId ?? (sameSource ? existing.sessionId : undefined) };
      break;
  }

  return validateHoursRecord(draft);
}

/**
 * Validates the fields needed to save hours for their requested source.
 * @param input - Fields from creation or a merged edit.
 * @example validateHoursRecord({ ...fields, type: 'session', sessionId })
 */
function validateHoursRecord(input: unknown) {
  const parsed = hoursRecordSchema.safeParse(input);
  if (!parsed.success) {
    throw createValidationError(parsed.error.issues.map(issue => ({
      field: ['body', ...issue.path].join('.'),
      message: issue.message,
    })));
  }
  return parsed.data;
}

/**
 * Resolves an entry source and locks the selected session.
 * @param input - Validated entry.
 * @param trx - Owning transaction.
 * @example resolveHoursScope(input, trx) // source, category, and work date
 */
async function resolveHoursScope(input: ReturnType<typeof validateHoursRecord>, trx: typeof sql) {
  // 1. Use the supplied details for regular time.
  if (input.type === 'regular') return {
    programId: input.programId, category: input.category,
    sessionId: null, date: input.date,
  };

  // 2. Load the assigned session.
  const rows = await trx<Pick<SessionRow, 'programId' | 'date'>[]>`
    SELECT
      session.program_id,
      session.date
    FROM program_sessions session
    INNER JOIN users target_staff ON target_staff.id = ${input.staffId}
    WHERE session.id = ${input.sessionId}
      AND session.cancelled_at IS NULL
      AND EXISTS (
        SELECT 1
        FROM user_program_assignments assignment
        WHERE assignment.program_id = session.program_id
          AND assignment.user_id = target_staff.id
      )
    LIMIT 1
    FOR UPDATE OF session
  `;
  if (!rows.length) throw new NotFoundError('Assigned session not found');
  return {
    ...rows[0], category: 'session' as const,
    sessionId: input.sessionId,
  };
}

/**
 * Finds the one eligible cycle covering a work date.
 * @param date - Validated work date.
 * @param programId - Program whose assignments limit eligible cycles.
 * @param query - Defaults to the shared client; pass trx for a transaction.
 * @example resolveCycleForDate(date, programId, trx) // cycle ID, or 409
 */
async function resolveCycleForDate(date: HoursRow['date'], programId: HoursRow['programId'], query = sql) {
  // 1. Find the eligible cycle for the work date.
  const rows = await query<{ id: string }[]>`
    SELECT cycle.id
    FROM program_cycles cycle
    WHERE ${date}::date BETWEEN cycle.starts_on AND cycle.ends_on
      AND EXISTS (
        SELECT 1
        FROM program_cycle_assignments assignment
        WHERE assignment.program_id = ${programId}
          AND assignment.cycle_id = cycle.id
      )
    ORDER BY cycle.starts_on, cycle.id
    LIMIT 2
  `;
  if (!rows.length) throw new ConflictError('No cycle covers the selected work date');
  if (rows.length > 1) throw new ConflictError('Multiple cycles cover the selected work date');
  return rows[0].id;
}
