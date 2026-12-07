import type { AttendanceStatus } from '../../../../common/features/AttendanceStatusSelect/types';
import type { Session } from '../../../../common/types/session';
import type { DateRange } from '../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../http/client';
import type { YouthProfile } from '../../../Youth/types';
import type { Program, ProgramCycleAssignment } from '../../Programs/types';
import type {
  SessionFilters,
  SessionNote,
  SessionRosterMember,
  SessionType,
} from '../types';

type SessionFields = Pick<Session, 'sessionType' | 'title' | 'date' | 'startTime' | 'endTime' | 'description'>;
type CreateSessionInput = Pick<Session, 'programId' | 'sessionType' | 'title'> & Partial<SessionFields>;

export type SetSessionInput = CreateSessionInput | Partial<SessionFields>;

interface DeletedSessionResult {
  id: string;
  updatedProgramCycles?: ProgramCycleAssignment[];
}

export interface SessionReferenceData {
  programs: Program[];
  sessionTypes: SessionType[];
}

export interface SessionQueryInput {
  filters: SessionFilters;
  dateRange: DateRange;
}

export interface SessionAttendanceResult {
  roster: SessionRosterMember[];
  session: Session;
  updatedYouth?: YouthProfile[];
  updatedProgramCycle?: ProgramCycleAssignment;
}

export type SessionAttendanceRecord = Pick<SessionRosterMember, 'youthId'> & {
  status: AttendanceStatus;
  notes?: SessionRosterMember['notes'];
};

export type SessionNoteInput = Pick<SessionNote, 'category' | 'details'> & {
  youthIds: string[];
};

/**
 * Loads shared session scheduling programs and types.
 * @param opts - Request cancellation options.
 * @example getSessionReferenceData({ signal })
 */
export function getSessionReferenceData(opts?: RequestOptions): Promise<SessionReferenceData> {
  return apiClient.get<SessionReferenceData>('/sessions/reference-data', opts);
}

/**
 * Creates a session or edits an existing one with a full edit or a new date.
 * @param data - Creation fields with a program ID, or the fields to change on an existing session.
 * @param id - Saved session ID to edit; omit it to create a session.
 * @example await setSession({ date: '2030-03-10' }, sessionId) // moves the session
 */
export function setSession(data: SetSessionInput, id?: Session['id']): Promise<Session> {
  if (id) return apiClient.patch<Session>(`/sessions/${id}`, data);

  return apiClient.post<Session>('/sessions', data);
}

/**
 * Deletes a session and returns any updated program cycle assignments.
 * @param sessionId - Saved session ID to delete.
 * @example deleteSession('session-1')
 */
export function deleteSession(sessionId: string): Promise<DeletedSessionResult> {
  return apiClient.delete<DeletedSessionResult>(`/sessions/${sessionId}`);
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
  records: SessionAttendanceRecord[],
): Promise<SessionAttendanceResult> {
  return apiClient.put<SessionAttendanceResult>(`/sessions/${sessionId}/attendance`, { records });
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
 * Creates a session note and returns the saved record.
 * @param sessionId - Session receiving the note.
 * @param data - Category, details, and linked youth IDs.
 * @example createSessionNote('session-1', { category: 'general', details: 'Note', youthIds: [] })
 */
export function createSessionNote(sessionId: string, data: SessionNoteInput): Promise<SessionNote> {
  return apiClient.post<SessionNote>(`/sessions/${sessionId}/notes`, data);
}

/**
 * Updates an existing session note and returns the saved record.
 * @param sessionId - Session owning the note.
 * @param noteId - Saved note ID to update.
 * @param data - Replacement category, details, and linked youth IDs.
 * @example updateSessionNote('session-1', 'note-1', data)
 */
export function updateSessionNote(sessionId: string, noteId: string, data: SessionNoteInput): Promise<SessionNote> {
  return apiClient.put<SessionNote>(`/sessions/${sessionId}/notes/${noteId}`, data);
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
export function applySessionFilters(params: URLSearchParams, filters: SessionFilters): void {
  if (filters.programIds.length) params.set('programIds', filters.programIds.join(','));
  if (filters.cycleIds.length) params.set('cycleIds', filters.cycleIds.join(','));
  if (filters.sessionTypes.length) params.set('sessionTypes', filters.sessionTypes.join(','));
  if (filters.statuses.length) params.set('statuses', filters.statuses.join(','));
  if (filters.search) params.set('search', filters.search);
}
