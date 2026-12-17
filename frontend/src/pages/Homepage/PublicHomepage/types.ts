import type { Session } from '../../../../../backend/src/contracts/programming/sessions/session.schemas';
import type { Program } from '../../Programming/Programs/types';

export interface HomepageProgram extends Pick<Program, 'id' | 'title' | 'description' | 'enrollmentRequired' | 'minAge' | 'maxAge'> {
  sessions: Pick<Session, 'id' | 'title' | 'date'>[];
}
