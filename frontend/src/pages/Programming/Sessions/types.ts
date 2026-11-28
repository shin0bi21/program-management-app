import type { MutableRefObject } from 'react';
import type { ConfirmAction } from '../../../common/components/ConfirmModal/types';
import type { AttendanceStatus } from '../../../common/features/AttendanceStatusSelect/types';
import type { Session } from '../../../common/features/programming/sessions/types';
import type { SetSessionInput } from './api/sessions.api';
import type { SessionAttendanceResult } from './components/SessionAttendanceModal/api/sessionAttendance.api';

// Applied controls shared by session collection views.
export interface SessionFilters {
  programIds: string[];
  cycleIds: string[];
  sessionTypes: Session['sessionType'][];
  statuses: SessionStatusFilter[];
  search: string;
}

export type SessionStatusFilter = 'upcoming' | 'completed';

// Shared table contracts.
export const SESSION_TABLE_KEYS = ['program', 'cycle', 'title', 'date', 'time', 'type', 'status'] as const;
export type SessionSortKey = typeof SESSION_TABLE_KEYS[number];

export interface SessionType {
  id: Session['sessionType'];
  name: string;
}

export interface SessionLinkedYouth {
  youthId: string;
  firstName: string;
  lastName: string;
}

export interface SessionRosterMember extends SessionLinkedYouth {
  status: AttendanceStatus | null;
  notes: string | null;
}

export type SessionNoteCategory =
  | 'general'
  | 'attendance'
  | 'behaviour'
  | 'achievement';

export interface SessionNote {
  id: string;
  sessionId: string;
  category: SessionNoteCategory;
  details: string;
  createdAt: string;
  updatedAt: string;
  createdByName: string | null;
  youth: SessionLinkedYouth[];
}

export interface YouthSessionNote extends SessionNote {
  cycleId: string;
  sessionTitle: string | null;
  date: string;
  cycle: string;
  programId: string;
  program: string;
  enrollmentRequired: boolean;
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
  updatedAt: string;
  createdByName: string | null;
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

export interface SessionActions {
  isSessionPending: (sessionId: Session['id']) => boolean;
  add: (context?: AddSessionFormContext) => void;
  edit: (session: Session) => void;
  delete: (session: Session) => void;
  move: (session: Session, date: string) => Promise<Session | null>;
  sessionModal: {
    target: SessionModalState;
    close: () => void;
    save: (input: SetSessionInput) => Promise<Session>;
    onSaved: (session: Session) => void | Promise<void>;
  };
  attendanceModal: {
    target: SessionAttendanceTarget | null;
    open: (session: Session, roster: SessionRosterMember[]) => void;
    close: () => void;
    onSaved: (result: SessionAttendanceResult) => void;
  };
  confirmation: {
    action: ConfirmAction | null;
    close: () => void;
  };
  moveError: string | null;
  calendarRevision: number;
  calendarCacheRef: MutableRefObject<SessionCalendarCache>;
}
