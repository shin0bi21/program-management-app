type UnauthorizedHandler = (signal?: AbortSignal) => Promise<void>;

/** Signs the user in again after a 401; unset until auth registers it. */
export let reauthenticate: UnauthorizedHandler | undefined;

/**
 * Registers how a request rejected with 401 gets signed in again, so HTTP code never imports auth.
 * @param handler - Resolves once the request may be retried; rejects when sign-in is cancelled.
 * @example onUnauthorized(signal => authSession.requestSignIn(signal))
 */
export function onUnauthorized(handler: UnauthorizedHandler) {
  reauthenticate = handler;
}
