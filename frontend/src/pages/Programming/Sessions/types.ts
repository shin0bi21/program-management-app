import type { Session } from '../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';

// Page state and actions.
export type AddSessionFormContext = Partial<Pick<Session, 'programId' | 'date'>>;

export interface SessionCalendarCache {
  upsert: (session: Session) => void;
  remove: (sessionId: string) => void;
}
