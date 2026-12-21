import { afterEach, describe, expect, it, vi } from 'vitest';
import { dateOfBirthSchema } from './dateOfBirth.ts';
import { setLeadSchema, signUpLeadSchema } from '../../../features/outreach/leads/common/contracts/lead.schemas.ts';
import { publicLeadSchema } from '../../../features/homepage/common/contracts/public.schemas.ts';

describe('Lead date of birth validation', () => {
  afterEach(() => vi.useRealTimers());

  it('accepts past DOBs regardless of age', () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 9, 28, 22));

    expect(dateOfBirthSchema.safeParse('2026-10-28').success).toBe(false);
    expect(dateOfBirthSchema.safeParse('2026-10-27').success).toBe(true);
    expect(dateOfBirthSchema.safeParse('1980-01-01').success).toBe(true);
  });

  it.each(['2012-02-30', '2011-02-29', '0000-01-01', '2012-2-02', '', '2099-01-01'])(
    'rejects impossible, malformed, or future DOB %s', dateOfBirth => {
      expect(dateOfBirthSchema.safeParse(dateOfBirth).success).toBe(false);
    },
  );

  it('accepts real leap-day birth dates', () => {
    expect(dateOfBirthSchema.safeParse('2012-02-29').success).toBe(true);
  });

  it('requires DOB on all intake forms', () => {
    const body = {
      youthFirstName: 'Test', youthLastName: 'Youth', school: 'Test School',
      contactPhoneNumber: '416-555-0101', contactRelationship: 'parent', discoverySource: 'online',
    };
    expect(setLeadSchema.body.safeParse(body).success).toBe(false);
    expect(setLeadSchema.body.safeParse({ ...body, dateOfBirth: '2012-01-01' }).success).toBe(true);
    expect(publicLeadSchema.body.safeParse({ ...body, submittedByRole: 'parent' }).success).toBe(false);
  });

  it('allows profile signup outside program age bounds when no program cycle is selected', () => {
    expect(signUpLeadSchema.body.safeParse({ dateOfBirth: '2000-01-01' }).success).toBe(true);
  });
});
