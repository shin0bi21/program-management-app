import { useSyncExternalStore } from 'react';
import type { AuthSession, AuthUser } from '../../../backend/src/features/auth/contracts/auth.schemas';
import { ApiError } from '../http/errors';
import { onUnauthorized } from '../http/unauthorized';
import queryClient from '../query/queryClient';
import { getSession, logout as requestLogout } from './api/auth.api';

/** Written on sign-in and logout so other tabs re-check the shared cookie; the value itself is unused. */
const AUTH_CHANGED_KEY = 'auth-changed';

const SIGNED_OUT: AuthSessionSnapshot = { user: null, role: null, permissions: [], prompting: false, loading: false };

export interface AuthSessionSnapshot {
  /** The signed-in account, or null when signed out. */
  user: AuthUser | null;
  role: string | null;
  permissions: string[];
  /** Whether the session expired and the user must sign in again to continue. */
  prompting: boolean;
  /** Whether the first check for an existing session is still running. */
  loading: boolean;
}

export interface AuthSessionStore {
  getSnapshot(): AuthSessionSnapshot;
  subscribe(listener: () => void): () => void;
  load(): Promise<void>;
  completeSignIn(session: AuthSession): void;
  requestSignIn(signal?: AbortSignal): Promise<void>;
  logout(): Promise<void>;
}

/**
 * Creates the store holding who is signed in, shared by HTTP request recovery and the React UI.
 * The session itself lives in an httpOnly cookie, so the store learns about it from the server.
 * Concurrent requests share one sign-in prompt, released when sign-in completes or the session ends.
 * @example const store = createAuthSession(); await store.load();
 */
export function createAuthSession(): AuthSessionStore {
  let snapshot: AuthSessionSnapshot = { ...SIGNED_OUT, loading: true };
  let pendingPromise: Promise<void> | null = null;
  /** Numbers each check of the session, so an outdated answer is ignored. */
  let latestCheck = 0;
  const waiters = new Set<{ resolve: () => void; reject: (error: unknown) => void }>();
  const listeners = new Set<() => void>();

  const publish = (next: AuthSessionSnapshot) => {
    snapshot = next;
    listeners.forEach(listener => listener());
  };

  /** Drops private data and any open prompt once nobody is signed in. */
  const endSession = () => {
    pendingPromise = null;
    queryClient.clear();
    publish(SIGNED_OUT);
    waiters.forEach(waiter => waiter.reject(new Error('Re-authentication was cancelled.')));
  };

  /**
   * Shows a session and releases waiting requests. When another account signed in from another tab,
   * the previous one ends first, so its cached data and waiting requests never carry over.
   */
  const startSession = ({ user, role, permissions }: AuthSession) => {
    if (snapshot.user && snapshot.user.id !== user.id) endSession();
    pendingPromise = null;
    publish({ user, role, permissions, prompting: false, loading: false });
    waiters.forEach(waiter => waiter.resolve());
  };

  /**
   * Reads who is signed in from the server; a newer check, sign-in, or logout replaces this one.
   * Only an answer from the server ends a session: a failed connection keeps the one on screen.
   */
  const load = async () => {
    const check = ++latestCheck;
    try {
      const session = await getSession();
      if (check === latestCheck) startSession(session);
    } catch (error) {
      if (check !== latestCheck) return;

      const rejected = error instanceof ApiError && (error.status === 401 || error.status === 403);
      if (rejected || !snapshot.user) endSession();
    }
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === AUTH_CHANGED_KEY) void load();
  };

  return {
    getSnapshot: () => snapshot,

    subscribe(listener) {
      if (!listeners.size) window.addEventListener('storage', onStorage);
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener('storage', onStorage);
      };
    },

    load,

    completeSignIn(session) {
      latestCheck++;
      startSession(session);
      notifyOtherTabs();
    },

    requestSignIn(signal) {
      if (signal?.aborted) return Promise.reject(signal.reason);
      if (!snapshot.user) return Promise.reject(new Error('Authentication required. Please log in.'));
      if (!signal && pendingPromise) return pendingPromise;

      const promise = new Promise<void>((resolve, reject) => {
        const cleanup = () => {
          signal?.removeEventListener('abort', abort);
          waiters.delete(waiter);
        };
        const waiter = {
          resolve: () => { cleanup(); resolve(); },
          reject: (error: unknown) => { cleanup(); reject(error); },
        };
        const abort = () => waiter.reject(signal?.reason);

        waiters.add(waiter);
        signal?.addEventListener('abort', abort, { once: true });
      });

      if (!signal) pendingPromise = promise;
      if (!snapshot.prompting) publish({ ...snapshot, prompting: true });

      return promise;
    },

    /** Rejects, leaving the user signed in, when the server can't confirm: only it can end the session. */
    async logout() {
      await requestLogout();
      latestCheck++;
      endSession();
      notifyOtherTabs();
    },
  };
}

export const authSession = createAuthSession();

// A request rejected as signed out waits for the sign-in prompt, then retries.
onUnauthorized(signal => authSession.requestSignIn(signal));

/**
 * Subscribes a React component to the shared authentication session.
 * @example const { user, isAuthenticated, permissions, logout } = useAuth();
 */
export function useAuth() {
  const snapshot = useSyncExternalStore(authSession.subscribe, authSession.getSnapshot);

  return {
    ...snapshot,
    isAuthenticated: snapshot.user !== null,
    logout: authSession.logout,
  };
}

/** Tells other tabs the shared cookie changed; blocked storage only delays them until their next request. */
function notifyOtherTabs() {
  try {
    localStorage.setItem(AUTH_CHANGED_KEY, String(Date.now()));
  } catch {
    // Signing in and out must work without browser storage.
  }
}
