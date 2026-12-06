interface JwtPayload {
  exp?: number;
  role?: string;
  permissions?: string[];
  [claim: string]: unknown;
}

/**
 * Decodes a base64url JWT segment into UTF-8 text, restoring the padding JWTs omit.
 * @param value - One unpadded base64url segment of a token.
 * @example decodeBase64Url('eyJleHAiOjF9') // '{"exp":1}'
 */
function decodeBase64Url(value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Decodes a JWT payload without verifying its signature.
 * Only the backend may treat token claims as trusted authorization data.
 * @param token - Encoded JWT.
 * @returns The payload claims, or null when the token is malformed.
 * @example decodeToken('header.eyJleHAiOjF9.signature') // { exp: 1 }
 */
export function decodeToken(token: string): JwtPayload | null {
  try {
    const [, encodedPayload] = token.split('.');
    if (!encodedPayload) return null;
    return JSON.parse(decodeBase64Url(encodedPayload)) as JwtPayload;
  } catch {
    return null;
  }
}

/**
 * Reads when a token expires, in epoch milliseconds, from its unverified `exp` claim.
 * @param token - Encoded JWT.
 * @returns Expiry time in milliseconds, or null when the token is unreadable or has no numeric `exp`.
 * @example getTokenExpiry(tokenWithExp1700000000) // 1700000000000
 */
export function getTokenExpiry(token: string): number | null {
  const payload = decodeToken(token);
  if (!payload || typeof payload.exp !== 'number') return null;
  return payload.exp * 1000;
}

/**
 * Checks whether a token has expired, treating unreadable tokens and tokens without `exp` as expired.
 * @param token - Encoded JWT.
 * @param now - Current time in epoch milliseconds.
 * @example isTokenExpired(token, expiry) // true at the exact expiry instant
 */
export function isTokenExpired(token: string, now = Date.now()): boolean {
  const expiry = getTokenExpiry(token);
  return expiry === null || expiry <= now;
}

/**
 * Calculates how long remains before a token expires.
 * @param token - Encoded JWT.
 * @param now - Current time in epoch milliseconds.
 * @returns Remaining milliseconds, zero once expired, or null when the expiry is unknown.
 * @example getTimeUntilExpiry(token, expiry - 5000) // 5000
 */
export function getTimeUntilExpiry(token: string, now = Date.now()): number | null {
  const expiry = getTokenExpiry(token);
  if (expiry === null) return null;
  return Math.max(0, expiry - now);
}
