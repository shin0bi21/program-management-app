import type { Session } from '../../../common/types/session';
import type { Program } from '../../Programming/Programs/types';

export interface HomepageProgram extends Pick<Program, 'id' | 'title' | 'description' | 'enrollmentRequired' | 'minAge' | 'maxAge'> {
  sessions: Pick<Session, 'id' | 'title' | 'date'>[];
}
