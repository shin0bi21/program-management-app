export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export const STORAGE_KEYS = {
  TOKEN: 'token',
  USER: 'user',
} as const;

export const DEFAULT_AUTH_PATH = '/settings/account';

const LAST_AUTH_PATH_PREFIX = 'lastAuthPath:';

const PUBLIC_AUTH_PATHS = new Set([
  '/login',
  '/verify-password',
  '/forgot-password',
  '/reset-password',
]);

/**
 * Names the browser-storage entry that holds one user's last authenticated page.
 * @param userId - Signed-in user's ID; each user gets a separate entry.
 * @example lastAuthPathKey('user-1') // 'lastAuthPath:user-1'
 */
function lastAuthPathKey(userId: string): string {
  return `${LAST_AUTH_PATH_PREFIX}${userId}`;
}

/**
 * Accepts in-app destinations a user may be returned to after signing in.
 * Rejects external or protocol-relative URLs and the public sign-in pages.
 * @param path - Pathname with an optional query string or hash.
 * @example isSafeAuthPath('/staff/tasks?view=table') // true
 * @example isSafeAuthPath('//example.com') // false
 * @example isSafeAuthPath('/login?next=1') // false
 */
function isSafeAuthPath(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//')) return false;

  const pathname = path.split(/[?#]/, 1)[0];
  return !PUBLIC_AUTH_PATHS.has(pathname);
}

/**
 * Saves the access token and signed-in user in browser storage.
 * @param token - Access token returned by sign-in or refresh.
 * @param user - Signed-in user's profile.
 * @example setAuthData(token, { id: 'user-1', firstName: 'Sam', lastName: 'Lee', email: 'sam@example.com' })
 */
export function setAuthData(token: string, user: AuthUser): void {
  localStorage.setItem(STORAGE_KEYS.TOKEN, token);
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
}

/**
 * Removes the access token and signed-in user, leaving remembered pages and other values in place.
 * @example clearAuthData()
 */
export function clearAuthData(): void {
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  localStorage.removeItem(STORAGE_KEYS.USER);
}

/**
 * Reads the saved access token.
 * @returns The token, or null when signed out.
 * @example getToken() // 'eyJ...' or null
 */
export function getToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.TOKEN);
}

/**
 * Reads the saved signed-in user.
 * @returns The user, or null when signed out or the saved value is malformed.
 * @example getUser()?.id // 'user-1'
 */
export function getUser(): AuthUser | null {
  const user = localStorage.getItem(STORAGE_KEYS.USER);
  if (!user) return null;

  try {
    return JSON.parse(user) as AuthUser;
  } catch {
    return null;
  }
}

/**
 * Remembers the authenticated page a user last visited on this device.
 * Ignores unsafe paths, and skips saving when browser storage is blocked.
 * @param userId - Signed-in user's ID; other users' entries are unaffected.
 * @param path - Pathname with an optional query string, e.g. '/staff/tasks?view=table'.
 * @example rememberAuthPath('user-1', '/staff/tasks?view=table')
 */
export function rememberAuthPath(userId: string, path: string): void {
  if (!userId || !isSafeAuthPath(path)) return;

  try {
    localStorage.setItem(lastAuthPathKey(userId), path);
  } catch {
    // Blocked browser storage must not interrupt navigation.
  }
}

/**
 * Finds where to send a user after sign-in: their last authenticated page on this device.
 * Falls back to `/settings/account` when no user is given, nothing safe is saved, or browser storage is blocked.
 * @param userId - Signed-in user's ID.
 * @example getLastAuthPath('user-1') // '/staff/tasks?view=table'
 * @example getLastAuthPath(undefined) // '/settings/account'
 */
export function getLastAuthPath(userId: string | undefined): string {
  if (!userId) return DEFAULT_AUTH_PATH;

  try {
    const path = localStorage.getItem(lastAuthPathKey(userId));
    return path && isSafeAuthPath(path) ? path : DEFAULT_AUTH_PATH;
  } catch {
    return DEFAULT_AUTH_PATH;
  }
}
