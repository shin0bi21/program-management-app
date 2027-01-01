import type { UserRole } from '../contracts/access.schemas.ts';

/** The signed-in user attached to each authenticated request, read fresh from their session. */
export interface SessionUser {
  userId: string;
  role: UserRole;
}
