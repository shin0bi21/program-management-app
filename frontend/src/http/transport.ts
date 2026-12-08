import { NetworkError, RequestTimeoutError } from './errors';

const DEVELOPMENT_API_BASE_URL = import.meta.env.VITE_API_URL;
const PRODUCTION_API_BASE_URL = '/api';

const API_BASE_URL = (DEVELOPMENT_API_BASE_URL || PRODUCTION_API_BASE_URL).replace(/\/+$/, '');

const REQUEST_TIMEOUT_MS = 15_000;

export const apiUrl = (route: string) => `${API_BASE_URL}/${route.replace(/^\/+/, '')}`;

/**
 * Sends one fetch and keeps cancellation and the 15-second timeout active until the consumer finishes reading the body.
 * @param url - Absolute or API-prefixed request URL.
 * @param init - Fetch options; the transport supplies the abort signal.
 * @param consume - Reads the response body while cancellation and timeout still apply.
 * @param callerSignal - Caller cancellation, e.g. from effect cleanup.
 * @example request(apiUrl('/auth/refresh'), { method: 'POST' }, response => response.json())
 */
export async function request<T>(
  url: string,
  init: RequestInit,
  consume: (response: Response) => Promise<T>,
  callerSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  const abortFromCaller = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) {
    abortFromCaller();
  } else {
    callerSignal?.addEventListener('abort', abortFromCaller, { once: true });
  }

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    return await consume(response);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      if (timedOut) throw new RequestTimeoutError(REQUEST_TIMEOUT_MS);
      throw error;
    }
    if (error instanceof TypeError) throw new NetworkError();
    throw error;
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener('abort', abortFromCaller);
  }
}
