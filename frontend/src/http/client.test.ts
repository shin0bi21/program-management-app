import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './client';
import { authSession } from '../auth/session';

const session = {
  user: { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' },
  role: 'staff',
  permissions: [],
};

let unsubscribePromptListener: (() => void) | undefined;

describe('apiClient re-authentication', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    authSession.completeSignIn(session);
  });

  afterEach(() => {
    unsubscribePromptListener?.();
    unsubscribePromptListener = undefined;
    vi.unstubAllGlobals();
  });

  it('sends the session cookie and waits after a 401, then retries once signed in', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse(401, { error: 'Unauthorized' }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    const request = apiClient.get<{ ok: boolean }>('/protected');
    await vi.waitFor(() => expect(authSession.getSnapshot().prompting).toBe(true));
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/protected$/), expect.objectContaining({ credentials: 'include' }));

    authSession.completeSignIn(session);

    await expect(request).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('rejects when the single retry also returns 401 without prompting again', async () => {
    let promptCount = 0;
    unsubscribePromptListener = authSession.subscribe(() => {
      if (authSession.getSnapshot().prompting) promptCount += 1;
    });
    vi.mocked(fetch).mockImplementation(async () => jsonResponse(401, { error: 'Unauthorized' }));

    const request = apiClient.get('/protected');
    await vi.waitFor(() => expect(authSession.getSnapshot().prompting).toBe(true));
    authSession.completeSignIn(session);

    await expect(request).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(authSession.getSnapshot().prompting).toBe(false);
    expect(promptCount).toBe(1);
  });

  it('returns a 401 to callers that opted out without prompting', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse(401, { error: 'Invalid credentials' }));

    await expect(apiClient.post('/auth/login', {}, { auth: false })).rejects.toMatchObject({ status: 401 });
    expect(authSession.getSnapshot().prompting).toBe(false);
  });

  it('accepts an empty successful delete response', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 204 }));

    await expect(apiClient.delete<void>('/tasks/task-1')).resolves.toBeUndefined();
  });

  it('returns blob responses through the shared request pipeline', async () => {
    const blob = new Blob(['report'], { type: 'text/plain' });
    vi.mocked(fetch).mockResolvedValue(new Response(blob, { status: 200 }));

    const result = await apiClient.download('/reports/example');

    expect(result.type).toContain('text/plain');
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/reports\/example$/), expect.objectContaining({
      method: 'GET',
    }));

    vi.mocked(fetch).mockResolvedValue(new Response(blob, { status: 200 }));
    const rendered = await apiClient.postDownload('/reports/example', { attendance: [] });
    expect(rendered.type).toContain('text/plain');
    expect(fetch).toHaveBeenLastCalledWith(expect.stringMatching(/\/api\/reports\/example$/), expect.objectContaining({
      method: 'POST', body: JSON.stringify({ attendance: [] }),
      headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
    }));
  });

  it('cancels one waiting request without cancelling the shared re-login', async () => {
    vi.mocked(fetch).mockImplementation(async () => jsonResponse(401, { error: 'Unauthorized' }));
    const controller = new AbortController();
    const cancelled = apiClient.get('/cancelled', { signal: controller.signal });
    const rejection = cancelled.catch((error: unknown) => error);
    const remaining = apiClient.get('/remaining');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(authSession.getSnapshot().prompting).toBe(true));

    controller.abort();
    await expect(rejection).resolves.toMatchObject({ name: 'AbortError' });
    expect(authSession.getSnapshot().prompting).toBe(true);
    vi.mocked(fetch).mockClear();
    vi.mocked(fetch).mockImplementation(async () => jsonResponse(200, { ok: true }));
    authSession.completeSignIn(session);

    await expect(remaining).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/remaining$/), expect.anything());
  });
});

/**
 * Creates a fetch response with the supplied status and JSON body.
 * @example jsonResponse(200, { ok: true })
 */
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
