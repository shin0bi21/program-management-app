const DEFAULT_AUTH_PATH = '/settings/account';

const LAST_AUTH_PATH_PREFIX = 'lastAuthPath:';

const PUBLIC_AUTH_PATHS = new Set([
  '/login',
  '/forgot-password',
  '/reset-password',
]);

/**
 * Names the browser-storage entry that holds one user's last authenticated page.
 * @param userId - Signed-in user's ID; each user gets a separate entry.
 * @example lastAuthPathKey('user-1') // 'lastAuthPath:user-1'
 */
function lastAuthPathKey(userId: string) {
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
function isSafeAuthPath(path: string) {
  if (!path.startsWith('/') || path.startsWith('//')) return false;

  const pathname = path.split(/[?#]/, 1)[0];
  return !PUBLIC_AUTH_PATHS.has(pathname);
}

/**
 * Remembers the authenticated page a user last visited on this device.
 * Ignores unsafe paths, and skips saving when browser storage is blocked.
 * @param userId - Signed-in user's ID; other users' entries are unaffected.
 * @param path - Pathname with an optional query string, e.g. '/staff/tasks?view=table'.
 * @example rememberAuthPath('user-1', '/staff/tasks?view=table')
 */
export function rememberAuthPath(userId: string, path: string) {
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
export function getLastAuthPath(userId: string | undefined) {
  if (!userId) return DEFAULT_AUTH_PATH;

  try {
    const path = localStorage.getItem(lastAuthPathKey(userId));
    return path && isSafeAuthPath(path) ? path : DEFAULT_AUTH_PATH;
  } catch {
    return DEFAULT_AUTH_PATH;
  }
}
