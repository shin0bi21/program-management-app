/**
 * Signed-in sessions for route tests.
 */
import { vi } from 'vitest';
import { sql } from '../../db/client.ts';
import * as sessions from '../../../features/auth/services/session.service.ts';
import type { Permission } from '../../types/auth.ts';

const permissionOverrides = new Map<string, string[]>();

/**
 * Signs a seeded user in and returns the session cookie value, with their role's own permissions by default.
 * @param permissions - Replaces the role's permissions for this session only, to test one capability alone.
 * @example app.inject({ url: '/api/tasks', cookies: { session: await createTestSession(userId, ['read:tasks']) } })
 */
export async function createTestSession(userId: string, permissions?: string[]): Promise<string> {
  const token = await sessions.createSession(sql, userId);
  if (permissions) {
    permissionOverrides.set(token, permissions);
    applyPermissionOverrides();
  }
  return token;
}

/** Applies the test session's permissions to both authentication and direct session reads. */
function applyPermissionOverrides(): void {
  if (vi.isMockFunction(sessions.authenticateSession)) return;

  const authenticate = sessions.authenticateSession;
  vi.spyOn(sessions, 'authenticateSession').mockImplementation(async token => {
    const result = await authenticate(token);
    return { ...result, session: withTestPermissions(token, result.session) };
  });

  const readSession = sessions.getSession;
  vi.spyOn(sessions, 'getSession').mockImplementation(async token => {
    const session = await readSession(token);
    return session && withTestPermissions(token, session);
  });
}

/** Replaces the role permissions only for tokens issued with an explicit override. */
function withTestPermissions(token: string, session: NonNullable<Awaited<ReturnType<typeof sessions.getSession>>>) {
  const permissions = permissionOverrides.get(token);
  return permissions ? { ...session, permissions: permissions as Permission[] } : session;
}
