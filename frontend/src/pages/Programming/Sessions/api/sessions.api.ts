import type { CreateSessionInput, Session, SessionFilters, SessionReferenceData, SetSessionInput } from '../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionNote, SessionNoteReferenceData, SetSessionNoteInput } from '../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import type { SessionRosterMember, SetSessionAttendanceInput, SetSessionAttendanceResult } from '../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import type { DateRange } from '../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../http/client';

export interface SessionQueryInput {
  filters: SessionFilters;
  dateRange: DateRange;
}

/**
 * Loads shared session scheduling programs and types.
 * @param opts - Request cancellation options.
 * @example getSessionReferenceData({ signal })
 */
export function getSessionReferenceData(opts?: RequestOptions): Promise<SessionReferenceData> {
  return apiClient.get<SessionReferenceData>('/sessions/reference-data', opts);
}

/**
 * Creates a session or updates an existing session's provided fields.
 * @param data - Creation fields with a program ID, or fields to change on edit.
 * @param id - Saved session ID to update; omit it to create a session.
 * @example await setSession({ date: '2030-03-10' }, sessionId) // moves only the session date
 */
export function setSession(data: CreateSessionInput): Promise<Session>;
export function setSession(data: Partial<SetSessionInput>, id: Session['id']): Promise<Session>;
export function setSession(data: CreateSessionInput | Partial<SetSessionInput>, id?: Session['id']): Promise<Session> {
  if (id) return apiClient.patch<Session>(`/sessions/${id}`, data);

  return apiClient.post<Session>('/sessions', data);
}

/**
 * Deletes a saved session.
 * @param sessionId - Saved session ID to delete.
 * @example deleteSession('session-1')
 */
export function deleteSession(sessionId: string): Promise<void> {
  return apiClient.delete<void>(`/sessions/${sessionId}`);
}

/**
 * Loads the attendance roster for a saved session.
 * @param sessionId - Session whose roster is requested.
 * @param opts - Request cancellation options.
 * @example getSessionRoster('session-1', { signal })
 */
export function getSessionRoster(sessionId: string, opts?: RequestOptions): Promise<SessionRosterMember[]> {
  return apiClient.get<SessionRosterMember[]>(`/sessions/${sessionId}/roster`, opts);
}

/**
 * Saves attendance records for a session and returns updated roster and rollups.
 * @param sessionId - Session whose attendance is being saved.
 * @param records - Complete attendance selections to persist.
 * @example setSessionAttendance('session-1', records)
 */
export function setSessionAttendance(
  sessionId: string,
  records: SetSessionAttendanceInput['records'],
): Promise<SetSessionAttendanceResult> {
  return apiClient.put<SetSessionAttendanceResult>(`/sessions/${sessionId}/attendance`, { records });
}

/**
 * Loads session note category options and display labels.
 * @param opts - Request cancellation options.
 * @example getSessionNoteReferenceData({ signal })
 */
export function getSessionNoteReferenceData(opts?: RequestOptions): Promise<SessionNoteReferenceData> {
  return apiClient.get<SessionNoteReferenceData>('/sessions/notes/reference-data', opts);
}

/**
 * Loads notes linked to a saved session.
 * @param sessionId - Session whose notes are requested.
 * @param opts - Request cancellation options.
 * @example getSessionNotes('session-1', { signal })
 */
export function getSessionNotes(sessionId: string, opts?: RequestOptions): Promise<SessionNote[]> {
  return apiClient.get<SessionNote[]>(`/sessions/${sessionId}/notes`, opts);
}

/**
 * Creates or replaces a session note and returns the saved record.
 * @param sessionId - Session owning the note.
 * @param data - Category, details, and linked youth IDs.
 * @param noteId - Existing note ID; omit to create.
 * @example setSessionNote('session-1', { category: 'general', details: 'Note', youthIds: [] })
 */
export function setSessionNote(sessionId: string, data: SetSessionNoteInput, noteId?: string): Promise<SessionNote> {
  return noteId
    ? apiClient.put<SessionNote>(`/sessions/${sessionId}/notes/${noteId}`, data)
    : apiClient.post<SessionNote>(`/sessions/${sessionId}/notes`, data);
}

/**
 * Deletes a saved session note.
 * @param sessionId - Session owning the note.
 * @param noteId - Saved note ID to delete.
 * @example deleteSessionNote('session-1', 'note-1')
 */
export function deleteSessionNote(sessionId: string, noteId: string): Promise<void> {
  return apiClient.delete<void>(`/sessions/${sessionId}/notes/${noteId}`);
}

/**
 * Removes one youth link from a saved session note without deleting the note.
 * @param sessionId - Session owning the note.
 * @param noteId - Saved note ID to unlink.
 * @param youthId - Linked youth ID to remove.
 * @example unlinkSessionNoteYouth('session-1', 'note-1', 'youth-1')
 */
export function unlinkSessionNoteYouth(sessionId: string, noteId: string, youthId: string): Promise<void> {
  return apiClient.delete<void>(`/sessions/${sessionId}/notes/${noteId}/youth/${youthId}`);
}

/**
 * Serializes applied session controls for table and calendar requests.
 * @param params - Request parameters to extend with nonempty filters.
 * @param filters - Applied page search and selected filter IDs.
 * @example applySessionFilters(params, filters) // empty selections add no restriction
 */
export function applySessionFilters(params: URLSearchParams, filters: SessionFilters) {
  if (filters.programIds.length) params.set('programIds', filters.programIds.join(','));
  if (filters.cycleIds.length) params.set('cycleIds', filters.cycleIds.join(','));
  if (filters.sessionTypes.length) params.set('sessionTypes', filters.sessionTypes.join(','));
  if (filters.statuses.length) params.set('statuses', filters.statuses.join(','));
  if (filters.search) params.set('search', filters.search);
}
