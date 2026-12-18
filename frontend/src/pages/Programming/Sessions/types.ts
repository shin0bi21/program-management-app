import type { Session } from '../../../../../backend/src/features/programming/sessions/contracts/session.schemas';

// Page state and actions.
export type AddSessionFormContext = Partial<Pick<Session, 'programId' | 'date'>>;

export type SessionModalTarget =
  | { mode: 'add'; context: AddSessionFormContext }
  | { mode: 'edit'; session: Session };

export interface SessionCalendarCache {
  upsert: (session: Session) => void;
  remove: (sessionId: string) => void;
}
