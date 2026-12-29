import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '../http/errors';
import queryClient from '../query/queryClient';
import { getSession, logout } from './api/auth.api';
import { authSession, createAuthSession, useAuth } from './session';

vi.mock('./api/auth.api', () => ({ getSession: vi.fn(), logout: vi.fn() }));

const user = { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' };
const session = { user, role: 'staff', permissions: ['read:accounts'] };
const unauthorized = new ApiError(401, 'Please sign in to continue.');

describe('authSession', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    queryClient.clear();
  });

  afterEach(() => queryClient.clear());

  it('loads the signed-in account from the server', async () => {
    vi.mocked(getSession).mockResolvedValue(session);
    const store = createAuthSession();
    expect(store.getSnapshot()).toMatchObject({ user: null, loading: true });

    await store.load();

    expect(store.getSnapshot()).toEqual({ ...session, prompting: false, loading: false });
  });

  it.each([
    ['nobody is signed in', unauthorized],
    ['the server is unreachable', new NetworkError()],
  ])('finishes loading signed out when %s', async (_scenario, error) => {
    vi.mocked(getSession).mockRejectedValue(error);
    const store = createAuthSession();

    await store.load();

    expect(store.getSnapshot()).toMatchObject({ user: null, loading: false });
  });

  it('keeps a sign-in that finishes before the first check does', async () => {
    let rejectCheck!: (error: unknown) => void;
    vi.mocked(getSession).mockReturnValue(new Promise((_resolve, reject) => { rejectCheck = reject; }));
    const store = createAuthSession();
    const loading = store.load();

    store.completeSignIn(session);
    rejectCheck(unauthorized);
    await loading;

    expect(store.getSnapshot().user).toEqual(user);
  });

  it.each([
    ['older', [0, 1]],
    ['newer', [1, 0]],
  ])('shows the newest check when the %s one answers first', async (_scenario, order) => {
    const newest = { ...session, user: { ...user, id: 'user-2' } };
    const answers: ((value: typeof session) => void)[] = [];
    vi.mocked(getSession).mockImplementation(() => new Promise(resolve => { answers.push(resolve); }));
    const store = createAuthSession();
    const checks = [store.load(), store.load()];

    for (const index of order) {
      answers[index]!([session, newest][index]!);
      await checks[index];
    }

    expect(store.getSnapshot().user?.id).toBe('user-2');
  });

  it('ignores a check still running at logout', async () => {
    let answer!: (value: typeof session) => void;
    vi.mocked(getSession).mockReturnValue(new Promise(resolve => { answer = resolve; }));
    const store = signedInStore();
    const checking = store.load();

    await store.logout();
    answer(session);
    await checking;

    expect(store.getSnapshot().user).toBeNull();
  });

  it('shares one pending sign-in prompt across concurrent callers and resolves on completeSignIn', async () => {
    const store = signedInStore();
    const listener = vi.fn();
    store.subscribe(listener);

    const first = store.requestSignIn();
    const second = store.requestSignIn();
    expect(second).toBe(first);
    expect(store.getSnapshot().prompting).toBe(true);
    expect(listener).toHaveBeenCalledOnce();

    store.completeSignIn({ ...session, permissions: ['read:tasks'] });

    await expect(Promise.all([first, second])).resolves.toEqual([undefined, undefined]);
    expect(store.getSnapshot()).toMatchObject({ permissions: ['read:tasks'], prompting: false });
  });

  it('rejects instead of prompting when nobody is signed in', async () => {
    vi.mocked(getSession).mockRejectedValue(unauthorized);
    const store = createAuthSession();
    await store.load();

    await expect(store.requestSignIn()).rejects.toThrow('Authentication required');
    expect(store.getSnapshot().prompting).toBe(false);
  });

  it('rejects every waiting request on logout', async () => {
    const store = signedInStore();
    const waiting = Promise.allSettled([
      store.requestSignIn(),
      store.requestSignIn(new AbortController().signal),
    ]);

    await store.logout();

    expect(await waiting).toEqual([
      { status: 'rejected', reason: new Error('Re-authentication was cancelled.') },
      { status: 'rejected', reason: new Error('Re-authentication was cancelled.') },
    ]);
    expect(store.getSnapshot().prompting).toBe(false);
  });

  it('never releases waiting requests or cached data to a different account', async () => {
    const store = signedInStore();
    queryClient.setQueryData(['private', 'user-1'], 'private data');
    const waiting = store.requestSignIn();
    const rejection = expect(waiting).rejects.toThrow('Re-authentication was cancelled.');

    store.completeSignIn({ ...session, user: { ...user, id: 'user-2' } });

    await rejection;
    expect(queryClient.getQueryData(['private', 'user-1'])).toBeUndefined();
    expect(store.getSnapshot().user?.id).toBe('user-2');
  });

  it('clears the account and private cache after logout', async () => {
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
    vi.mocked(logout).mockRejectedValue(new NetworkError());
    const store = signedInStore();

    await expect(store.logout()).rejects.toThrow(NetworkError);

    expect(store.getSnapshot().user).toEqual(user);
  });

  it('re-checks the session when another tab signs in or out', async () => {
    authSession.completeSignIn(session);
    vi.mocked(getSession).mockRejectedValue(unauthorized);
    render(<AuthProbe />);

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'auth-changed' }));
    });

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
  });

  it('keeps the account on screen when a re-check cannot reach the server', async () => {
    vi.mocked(getSession).mockRejectedValue(new NetworkError());
    const store = signedInStore();

    await store.load();

    expect(store.getSnapshot().user).toEqual(user);
  });
});

function signedInStore() {
  const store = createAuthSession();
  store.completeSignIn(session);
  return store;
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
