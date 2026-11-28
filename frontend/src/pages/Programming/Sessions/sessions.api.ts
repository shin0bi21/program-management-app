import type { YouthProfile } from '../../Youth/types';
import type { ProgramCycleAssignment, Program } from '../Programs/types';
import { apiClient } from '../../../http/client';
import type { RequestOptions } from '../../../http/client';
import type { AttendanceStatus } from '../../../common/features/AttendanceStatusSelect/types';
import type { Session } from '../../../common/features/programming/sessions/types';
import type {
  SessionAttachment,
  SessionListFilters,
  SessionNote,
  SessionRosterMember,
  SessionSortKey,
  SessionType,
} from './types';
import type { CursorPage, CursorRequest } from '../../../query/types';

interface SessionCalendarFilters extends SessionListFilters {
  start: string;
  end: string;
}

type SessionNoteInput = Pick<SessionNote, 'category' | 'details'> & {
  youthIds: string[];
};

type SessionAttachmentInput = Pick<SessionAttachment, 'title' | 'description'> & {
  youthIds: string[];
};

type CreateSessionAttachmentInput = SessionAttachmentInput & {
  file: File;
};

type SessionFields = Pick<Session, 'sessionType' | 'title' | 'date' | 'startTime' | 'endTime' | 'description'>;

export type AttendanceYouth = Pick<YouthProfile, 'id' | 'firstName' | 'lastName'>;

export function getAttendanceYouth(opts?: RequestOptions): Promise<AttendanceYouth[]> {
  return opts
    ? apiClient.get<AttendanceYouth[]>('/youth', opts)
    : apiClient.get<AttendanceYouth[]>('/youth');
}

type CreateSessionInput = Pick<Session, 'programId' | 'sessionType' | 'title'> & Partial<SessionFields>;

type UpdateSessionInput = Pick<Session, 'id'> & Partial<SessionFields>;

export type SetSessionInput = CreateSessionInput | UpdateSessionInput;

export interface DeletedSessionResult {
  id: string;
  updatedProgramCycles?: ProgramCycleAssignment[];
}

/**
 * Saves a new session or updates an existing session with a full edit or a new date.
 * @param data - Session fields with a program ID for creation or a session ID for updates.
 * @example await setSession({ id: sessionId, date: '2030-03-10' })
 */
export function setSession(data: SetSessionInput): Promise<Session> {
  return apiClient.post<Session>('/sessions', data);
}

export function getSessionTypes(opts?: RequestOptions): Promise<SessionType[]> {
  return opts
    ? apiClient.get<SessionType[]>('/session-types', opts)
    : apiClient.get<SessionType[]>('/session-types');
}

export function getSessions(filters: SessionCalendarFilters, opts?: RequestOptions): Promise<Session[]>;
export function getSessions(
  filters: SessionListFilters,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<SessionSortKey>,
): Promise<CursorPage<Session>>;
export function getSessions(
  filters: SessionListFilters | SessionCalendarFilters = {},
  opts?: RequestOptions,
  pagination?: CursorRequest<SessionSortKey>,
): Promise<Session[] | CursorPage<Session>> {
  const query = new URLSearchParams();
  if (pagination && filters.dateRange) {
    const range = filters.dateRange;
    query.set('start', range.start);
    query.set('end', range.end);
  }
  if ('start' in filters) query.set('start', filters.start);
  if ('end' in filters) query.set('end', filters.end);
  if (filters.programIds?.length) query.set('programIds', filters.programIds.join(','));
  if (filters.cycleIds?.length) query.set('cycleIds', filters.cycleIds.join(','));
  if (filters.sessionTypes?.length) query.set('sessionTypes', filters.sessionTypes.join(','));
  if (filters.statuses?.length) query.set('statuses', filters.statuses.join(','));
  if (filters.search) query.set('search', filters.search);
  if (pagination) {
    query.set('sort', pagination.key);
    query.set('direction', pagination.direction);
    query.set('paginate', 'true');
    if (pagination.cursor) query.set('cursor', pagination.cursor);
  }
  const suffix = query.toString();
  const path = `/sessions${suffix ? `?${suffix}` : ''}`;
  return opts
    ? apiClient.get<Session[] | CursorPage<Session>>(path, opts)
    : apiClient.get<Session[] | CursorPage<Session>>(path);
}

export function getSessionRoster(sessionId: string, opts?: RequestOptions): Promise<SessionRosterMember[]> {
  const path = `/sessions/${sessionId}/roster`;
  return opts
    ? apiClient.get<SessionRosterMember[]>(path, opts)
    : apiClient.get<SessionRosterMember[]>(path);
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

export function setSessionAttendance(
  sessionId: string,
  records: SessionAttendanceRecord[],
): Promise<SessionAttendanceResult> {
  return apiClient.put<SessionAttendanceResult>(`/sessions/${sessionId}/attendance`, { records });
}

export function getSessionNotes(sessionId: string, opts?: RequestOptions): Promise<SessionNote[]> {
  const path = `/sessions/${sessionId}/notes`;
  return opts ? apiClient.get<SessionNote[]>(path, opts) : apiClient.get<SessionNote[]>(path);
}

export function createSessionNote(sessionId: string, data: SessionNoteInput): Promise<SessionNote> {
  return apiClient.post<SessionNote>(`/sessions/${sessionId}/notes`, data);
}

export function updateSessionNote(sessionId: string, noteId: string, data: SessionNoteInput): Promise<SessionNote> {
  return apiClient.put<SessionNote>(`/sessions/${sessionId}/notes/${noteId}`, data);
}

export function deleteSessionNote(sessionId: string, noteId: string): Promise<void> {
  return apiClient.delete<void>(`/sessions/${sessionId}/notes/${noteId}`);
}

export function unlinkSessionNoteYouth(sessionId: string, noteId: string, youthId: string): Promise<void> {
  return apiClient.delete<void>(`/sessions/${sessionId}/notes/${noteId}/youth/${youthId}`);
}

export function getSessionAttachments(sessionId: string, opts?: RequestOptions): Promise<SessionAttachment[]> {
  const path = `/sessions/${sessionId}/attachments`;
  return opts
    ? apiClient.get<SessionAttachment[]>(path, opts)
    : apiClient.get<SessionAttachment[]>(path);
}

export function createSessionAttachment(
  sessionId: string,
  data: CreateSessionAttachmentInput,
): Promise<SessionAttachment> {
  const form = new FormData();
  form.set('title', data.title);
  if (data.description) form.set('description', data.description);
  form.set('youthIds', JSON.stringify(data.youthIds));
  form.set('file', data.file);
  return apiClient.post<SessionAttachment>(`/sessions/${sessionId}/attachments`, form);
}

export function deleteSessionAttachment(sessionId: string, attachmentId: string): Promise<void> {
  return apiClient.delete<void>(`/sessions/${sessionId}/attachments/${attachmentId}`);
}

export function updateSessionAttachment(
  sessionId: string,
  attachmentId: string,
  data: SessionAttachmentInput,
): Promise<SessionAttachment> {
  return apiClient.put<SessionAttachment>(
    `/sessions/${sessionId}/attachments/${attachmentId}`,
    data,
  );
}

export function getSessionAttachmentFile(
  sessionId: string,
  attachmentId: string,
  opts?: RequestOptions,
): Promise<Blob> {
  return apiClient.download(
    `/sessions/${sessionId}/attachments/${attachmentId}/file`,
    opts,
  );
}

const attachmentExtensions: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'text/plain': '.txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

export const getSessionAttachmentDownloadName = (
  attachment: Pick<SessionAttachment, 'title' | 'mimeType'>,
): string => (
  `${attachment.title
    .split('')
    .map(character => character.charCodeAt(0) < 32 ? '-' : character)
    .join('')
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/[. ]+$/g, '')
    .trim() || 'attachment'}${attachmentExtensions[attachment.mimeType] ?? ''}`
);

export async function downloadSessionAttachment(sessionId: string, attachment: SessionAttachment): Promise<void> {
  const blob = await getSessionAttachmentFile(sessionId, attachment.id);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = getSessionAttachmentDownloadName(attachment);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function deleteSession(sessionId: string): Promise<DeletedSessionResult> {
  return apiClient.delete<DeletedSessionResult>(`/sessions/${sessionId}`);
}

export interface SessionReferenceData {
  programs: Program[];
  sessionTypes: SessionType[];
}

export function getSessionReferenceData(opts?: RequestOptions): Promise<SessionReferenceData> {
  return apiClient.get<SessionReferenceData>('/sessions/reference-data', opts);
}
