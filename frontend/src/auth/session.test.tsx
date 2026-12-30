import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession, AuthMessage } from '../../../backend/src/features/auth/contracts/auth.schemas';
import { ApiError, NetworkError } from '../http/errors';
import queryClient from '../query/queryClient';
import { authSession, useAuth } from './session';

const { getSession, logout } = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<AuthSession>>(),
  logout: vi.fn<() => Promise<AuthMessage>>(),
}));

vi.mock('./api/auth.api', () => ({ getSession, logout }));

const user = { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' };
const session: AuthSession = { user, role: 'staff', permissions: ['read:accounts'] };
const unauthorized = new ApiError(401, 'Please sign in to continue.');

describe('authSession', () => {
  beforeEach(async () => {
    logout.mockResolvedValue({ message: 'Logged out' });
    await authSession.logout();
    vi.resetAllMocks();
    localStorage.clear();
    queryClient.clear();
  });

  afterEach(() => queryClient.clear());

  it('loads the signed-in account from the server', async () => {
    getSession.mockResolvedValue(session);
    const freshSession = await importFreshSession();
    expect(freshSession.getSnapshot()).toMatchObject({ user: null, loading: true });

    await freshSession.load();

    expect(freshSession.getSnapshot()).toEqual({ ...session, prompting: false, loading: false });
  });

  it.each([
    ['nobody is signed in', unauthorized],
    ['the server is unreachable', new NetworkError()],
  ])('finishes loading signed out when %s', async (_scenario, error) => {
    getSession.mockRejectedValue(error);
    const freshSession = await importFreshSession();
    expect(freshSession.getSnapshot().loading).toBe(true);

    await freshSession.load();

    expect(freshSession.getSnapshot()).toMatchObject({ user: null, loading: false });
  });

  it('keeps public requests running when the check finds nobody signed in', async () => {
    let finishRequest!: (value: string) => void;
    const request = queryClient.fetchQuery({
      queryKey: ['public'],
      queryFn: () => new Promise<string>(resolve => { finishRequest = resolve; }),
    });
    getSession.mockRejectedValue(unauthorized);

    await authSession.load();
    finishRequest('public data');
    await request;

    expect(queryClient.getQueryData(['public'])).toBe('public data');
  });

  it('keeps a sign-in that finishes before the first check does', async () => {
    let rejectCheck!: (error: unknown) => void;
    getSession.mockReturnValue(new Promise((_resolve, reject) => { rejectCheck = reject; }));
    const loading = authSession.load();

    authSession.completeSignIn(session);
    rejectCheck(unauthorized);
    await loading;

    expect(authSession.getSnapshot().user).toEqual(user);
  });

  it.each([
    ['older', [0, 1]],
    ['newer', [1, 0]],
  ])('shows the newest check when the %s one answers first', async (_scenario, order) => {
    const newest = { ...session, user: { ...user, id: 'user-2' } };
    const answers: ((value: AuthSession) => void)[] = [];
    getSession.mockImplementation(() => new Promise(resolve => { answers.push(resolve); }));
    const checks = [authSession.load(), authSession.load()];

    for (const index of order) {
      answers[index]!([session, newest][index]!);
      await checks[index];
    }

    expect(authSession.getSnapshot().user?.id).toBe('user-2');
  });

  it('ignores a check still running at logout', async () => {
    let answer!: (value: AuthSession) => void;
    getSession.mockReturnValue(new Promise(resolve => { answer = resolve; }));
    logout.mockResolvedValue({ message: 'Logged out' });
    authSession.completeSignIn(session);
    const checking = authSession.load();

    await authSession.logout();
    answer(session);
    await checking;

    expect(authSession.getSnapshot().user).toBeNull();
  });

  it('shares one pending sign-in prompt across concurrent callers and resolves on completeSignIn', async () => {
    authSession.completeSignIn(session);
    const listener = vi.fn();
    const unsubscribe = authSession.subscribe(listener);

    try {
      const first = authSession.requestSignIn();
      const second = authSession.requestSignIn();
      expect(second).toBe(first);
      expect(authSession.getSnapshot().prompting).toBe(true);
      expect(listener).toHaveBeenCalledOnce();

      authSession.completeSignIn({ ...session, permissions: ['read:tasks'] });

      await expect(Promise.all([first, second])).resolves.toEqual([undefined, undefined]);
      expect(authSession.getSnapshot()).toMatchObject({ permissions: ['read:tasks'], prompting: false });
    } finally {
      unsubscribe();
    }
  });

  it('rejects instead of prompting when nobody is signed in', async () => {
    await expect(authSession.requestSignIn()).rejects.toThrow('Authentication required');
    expect(authSession.getSnapshot().prompting).toBe(false);
  });

  it('rejects every waiting request on logout', async () => {
    logout.mockResolvedValue({ message: 'Logged out' });
    authSession.completeSignIn(session);
    const waiting = Promise.allSettled([
      authSession.requestSignIn(),
      authSession.requestSignIn(new AbortController().signal),
    ]);

    await authSession.logout();

    expect(await waiting).toEqual([
      { status: 'rejected', reason: new Error('Re-authentication was cancelled.') },
      { status: 'rejected', reason: new Error('Re-authentication was cancelled.') },
    ]);
    expect(authSession.getSnapshot().prompting).toBe(false);
  });

  it('never releases waiting requests or cached data to a different account', async () => {
    authSession.completeSignIn(session);
    queryClient.setQueryData(['private', 'user-1'], 'private data');
    const waiting = authSession.requestSignIn();
    const rejection = expect(waiting).rejects.toThrow('Re-authentication was cancelled.');

    authSession.completeSignIn({ ...session, user: { ...user, id: 'user-2' } });

    await rejection;
    expect(queryClient.getQueryData(['private', 'user-1'])).toBeUndefined();
    expect(authSession.getSnapshot().user?.id).toBe('user-2');
  });

  it('clears the account and private cache after logout', async () => {
    logout.mockResolvedValue({ message: 'Logged out' });
    authSession.completeSignIn(session);
    queryClient.setQueryData(['private', 'user-1'], 'private data');

    render(<AuthProbe />);
    expect(screen.getByText('Signed in as test@example.com')).toBeInTheDocument();
    expect(screen.getByText('Permissions: read:accounts')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(screen.getByText('Signed out')).toBeInTheDocument());
    expect(screen.getByText('Permissions:')).toBeInTheDocument();
    expect(queryClient.getQueryData(['private', 'user-1'])).toBeUndefined();
  });

  it('stays signed in when the server cannot confirm the logout', async () => {
    logout.mockRejectedValue(new NetworkError());
    authSession.completeSignIn(session);

    await expect(authSession.logout()).rejects.toThrow(NetworkError);

    expect(authSession.getSnapshot().user).toEqual(user);
  });

  it('re-checks the session when another tab signs in or out', async () => {
    authSession.completeSignIn(session);
    getSession.mockRejectedValue(unauthorized);
    render(<AuthProbe />);

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'auth-changed' }));
    });

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
  });

  it('keeps the account on screen when a re-check cannot reach the server', async () => {
    getSession.mockRejectedValue(new NetworkError());
    authSession.completeSignIn(session);

    await authSession.load();

    expect(authSession.getSnapshot().user).toEqual(user);
  });
});

/**
 * Loads a fresh module evaluation so unbooted `loading: true` state can be observed independently of test order.
 * @example const freshSession = await importFreshSession();
 */
async function importFreshSession() {
  vi.resetModules();
  const module = await import('./session');
  return module.authSession;
}

function AuthProbe() {
  const auth = useAuth();

  return (
    <>
      <p>{auth.isAuthenticated ? `Signed in as ${auth.user?.email}` : 'Signed out'}</p>
      <p>Permissions: {auth.permissions.join(', ')}</p>
      <button onClick={() => void auth.logout()}>Sign out</button>
    </>
  );
}
