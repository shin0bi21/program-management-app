/**
 * Signed-in sessions for route tests.
 */
import { createSession } from '../../../features/auth/services/session.service.ts';
import { sql } from '../../db/client.ts';

/**
 * Signs a seeded user in and returns the session cookie value.
 * @example app.inject({ url: '/api/tasks', cookies: { session: await createTestSession(userId) } })
 */
export function createTestSession(userId: string): Promise<string> {
  return createSession(sql, userId);
}
