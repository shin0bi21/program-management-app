// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Program } from '../../../../../../backend/src/contracts/programming/programs/program.schemas';
import { nextSessionDate } from './sessionSchedule';

const program: Program = {
  id: 'program-1', title: 'Art', enrollmentRequired: false, minAge: null, maxAge: null,
  defaultDayOfWeek: 'tuesday', defaultStartTime: '17:30', defaultEndTime: '19:30', description: null, type: 'youth',
};

describe('program session scheduling', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['2026-10-26T19:00', '2026-10-27'],
    ['2026-10-27T17:29:59', '2026-10-27'],
    ['2026-10-27T17:30', '2026-11-03'],
    ['2026-10-27T21:00', '2026-11-03'],
  ])('chooses the next available default weekday at local %s', (now, date) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(now));

    expect(nextSessionDate(program)).toBe(date);
  });
});
