import type { Session } from '../../../common/types/session';

export type HomepageSession = Pick<Session, 'id' | 'title' | 'date'>;

export interface HomepageProgram {
  id: string;
  title: string;
  description: string | null;
  enrollmentRequired: boolean;
  minAge: number | null;
  maxAge: number | null;
  sessions: HomepageSession[];
}
