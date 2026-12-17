import type { Session } from '../../../../../backend/src/contracts/programming/sessions/session.schemas';
import type { Program } from '../../../../../backend/src/contracts/programming/programs/program.schemas';

export interface HomepageProgram extends Pick<Program, 'id' | 'title' | 'description' | 'enrollmentRequired' | 'minAge' | 'maxAge'> {
  sessions: Pick<Session, 'id' | 'title' | 'date'>[];
}
