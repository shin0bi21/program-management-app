import type { AttendanceStatus } from '../../../common/features/AttendanceStatusSelect/types';
import type { Session } from '../../../common/types/session';

// Applied controls shared by session collection views.
export interface SessionFilters {
  programIds: string[];
  cycleIds: string[];
  sessionTypes: Session['sessionType'][];
  statuses: SessionStatusFilter[];
  search: string;
}

export const SESSION_STATUS_FILTERS = ['upcoming', 'completed'] as const;
type SessionStatusFilter = typeof SESSION_STATUS_FILTERS[number];

// Shared table contracts.
export const SESSION_TABLE_KEYS = ['program', 'cycle', 'title', 'date', 'time', 'type', 'status'] as const;
export type SessionSortKey = typeof SESSION_TABLE_KEYS[number];

export interface SessionType {
  id: Session['sessionType'];
  name: string;
}

interface SessionLinkedYouth {
  youthId: string;
  firstName: string;
  lastName: string;
}

export interface SessionRosterMember extends SessionLinkedYouth {
  status: AttendanceStatus | null;
  notes: string | null;
}

export const SESSION_NOTE_CATEGORIES = [
  'general',
  'attendance',
  'behaviour',
  'achievement',
] as const;
export type SessionNoteCategory = typeof SESSION_NOTE_CATEGORIES[number];

export interface SessionNote {
  id: string;
  sessionId: string;
  category: SessionNoteCategory;
  details: string;
  createdAt: string;
  createdBy: string | null;
  youth: SessionLinkedYouth[];
}

export interface SessionAttachment {
  id: string;
  sessionId: string;
  title: string;
  description: string | null;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
  createdBy: string | null;
  youth: SessionLinkedYouth[];
}

// Page state and actions.
export type AddSessionFormContext = Partial<Pick<Session, 'programId' | 'date'>>;

export type SessionModalState =
  | { mode: 'add'; context: AddSessionFormContext }
  | { mode: 'edit'; session: Session }
  | null;

export interface SessionAttendanceTarget {
  session: Session;
  roster: SessionRosterMember[];
}

export interface SessionCalendarCache {
  upsert: (session: Session) => void;
  remove: (sessionId: string) => void;
}
