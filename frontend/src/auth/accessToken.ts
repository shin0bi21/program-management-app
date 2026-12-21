import { refreshTokenSchema } from '../../../backend/src/features/auth/common/contracts/auth.schemas';
import { apiUrl, request } from '../http/transport';
import { getTimeUntilExpiry, isTokenExpired } from './jwt';
import { reAuthCoordinator } from './reauth/reAuthCoordinator';
import { clearAuthData, getToken, getUser, setAuthData, STORAGE_KEYS } from './storage';

const REFRESH_COOLDOWN_MS = 5 * 60 * 1000;
const REFRESH_THRESHOLD_MS = 10 * 60 * 1000;

let lastRefreshedToken: string | null = null;
let lastRefreshAt = 0;
let pendingRefresh: Promise<string> | null = null;

class SessionError extends Error {
  constructor(message = 'Authentication required. Please log in.') {
    super(message);
    this.name = 'SessionError';
  }
}

/**
 * Returns the stored access token when it is present and unexpired.
 * @param message - SessionError message used when no valid token is stored.
 * @example requireValidStoredAccessToken() // throws SessionError after logout
 */
function requireValidStoredAccessToken(message?: string) {
  const token = getToken();
  if (!token || isTokenExpired(token)) {
    throw new SessionError(message);
  }
  return token;
}

/**
 * Supplies a token for the next request: re-authenticates an expired token and refreshes one
 * within 10 minutes of expiry, unless that token was already refreshed in the last 5 minutes.
 * Throws SessionError when no token is stored, and rejects when the signal aborts.
 * @param signal - Cancels the wait for re-authentication.
 * @example await getValidAccessToken(signal) // stored token, or a refreshed one near expiry
 */
export async function getValidAccessToken(signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  const token = getToken();

  if (!token) throw new SessionError();
  if (isTokenExpired(token)) return reauthenticateAccessToken(signal);

  const timeUntilExpiry = getTimeUntilExpiry(token);
  const nearExpiry = timeUntilExpiry !== null && timeUntilExpiry < REFRESH_THRESHOLD_MS;
  const refreshedRecently = token === lastRefreshedToken
    && Date.now() - lastRefreshAt <= REFRESH_COOLDOWN_MS;

  return nearExpiry && !refreshedRecently ? refreshAccessToken() : token;
}

/**
 * Refreshes the access token once for all concurrent callers and records when it was refreshed.
 * @example await refreshAccessToken() // callers during an in-flight refresh share its result
 */
async function refreshAccessToken(): Promise<string> {
  if (pendingRefresh) return pendingRefresh;

  pendingRefresh = requestAccessTokenRefresh()
    .then((token) => {
      lastRefreshedToken = token;
      lastRefreshAt = Date.now();
      return token;
    })
    .finally(() => {
      pendingRefresh = null;
    });
  return pendingRefresh;
}

/**
 * Exchanges the refresh cookie for a new access token and stores it with the signed-in user.
 * Any failure clears auth data and sends the browser to /login before rethrowing.
 * @example await requestAccessTokenRefresh() // POST /auth/refresh
 */
async function requestAccessTokenRefresh(): Promise<string> {
  return request(apiUrl('/auth/refresh'), {
    method: 'POST',
    credentials: 'include',
  }, async response => {
    try {
      if (!response.ok) throw new Error('Token refresh failed');

      const refreshed = refreshTokenSchema.response[200].safeParse(await response.json());
      if (!refreshed.success) throw new Error('Token refresh returned an invalid response');
      const { token } = refreshed.data;
      const existingUser = getUser();
      if (existingUser) {
        setAuthData(token, existingUser);
      } else {
        localStorage.setItem(STORAGE_KEYS.TOKEN, token);
      }
      return token;
    } catch (error) {
      clearAuthData();
      window.location.href = '/login';
      throw error;
    }
  });
}

/**
 * Waits for the shared re-login prompt to finish, then returns the newly stored token.
 * Rejects when the prompt is cancelled, the signal aborts, or no valid token was stored.
 * @param signal - Stops this caller waiting without closing the prompt for others.
 * @example const token = await reauthenticateAccessToken(signal) // after a 401
 */
export async function reauthenticateAccessToken(signal?: AbortSignal): Promise<string> {
  await reAuthCoordinator.requestReAuth(signal);
  return requireValidStoredAccessToken('Re-authentication did not produce a valid session.');
}
