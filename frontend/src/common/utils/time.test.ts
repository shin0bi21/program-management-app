// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatTime, getAge } from './time';

describe('formatTime', () => {
  it('formats seconds as minutes and zero-padded seconds', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65)).toBe('1:05');
  });
});

describe('age utilities', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 26, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('calculates age from date-only values as of local today without timezone shifts', () => {
    expect(getAge('2012-07-26')).toBe(14);
    expect(getAge('2012-07-27')).toBe(13);
  });

  it('returns null when a birth date is unavailable', () => {
    expect(getAge(null)).toBeNull();
  });
});
