// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeToken, getTimeUntilExpiry, isTokenExpired } from './jwt';

describe('JWT helpers', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('decodes base64url and UTF-8 payloads without trusting the signature', () => {
    expect(decodeToken(token({ role: 'admin', label: 'Montréal' }))).toEqual({
      role: 'admin',
      label: 'Montréal',
    });
  });

  it('returns null for malformed tokens and payloads', () => {
    expect(decodeToken('not-a-jwt')).toBeNull();
    expect(decodeToken('header.%%%25.signature')).toBeNull();
  });

  it('reports missing, current, and past expirations as expired', () => {
    const now = 1_800_000_000_000;
    vi.useFakeTimers();
    vi.setSystemTime(now);

    expect(isTokenExpired(token({}))).toBe(true);
    expect(isTokenExpired(token({ exp: now / 1000 }))).toBe(true);
    expect(isTokenExpired(token({ exp: now / 1000 - 1 }))).toBe(true);
    expect(isTokenExpired(token({ exp: now / 1000 + 1 }))).toBe(false);
  });

  it('returns remaining time until expiration and clamps it to zero', () => {
    const exp = 1_800_000_001;
    const encodedToken = token({ exp });
    vi.useFakeTimers();

    vi.setSystemTime(exp * 1000 - 250);
    expect(getTimeUntilExpiry(encodedToken)).toBe(250);
    vi.setSystemTime(exp * 1000 + 250);
    expect(getTimeUntilExpiry(encodedToken)).toBe(0);
    expect(getTimeUntilExpiry(token({}))).toBeNull();
  });
});

function token(payload: object): string {
  return `header.${encodePayload(payload)}.signature`;
}

function encodePayload(payload: object): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
