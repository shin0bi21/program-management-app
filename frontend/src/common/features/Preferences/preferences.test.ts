// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  availableIds,
  normalizePreferences,
  preferenceOption,
  preferenceOptions,
  preferenceIds,
  preferenceText,
} from './preferences';

const fields = {
  view: preferenceOption(['calendar', 'table'], 'calendar'),
  search: preferenceText(),
  statuses: preferenceOptions(['active', 'inactive'], ['active']),
  programIds: preferenceIds(['program-1']),
};

describe('preference rules', () => {
  it('repairs malformed fields independently and preserves valid siblings', () => {
    expect(normalizePreferences(fields, {
      view: 'removed', search: '  workshop  ', statuses: ['inactive', 'removed', 3],
      programIds: ['program-1', 'removed'],
    })).toEqual({
      view: 'calendar', search: 'workshop', statuses: ['inactive'], programIds: ['program-1'],
    });
  });

  it.each([null, [], 'broken', 42])('uses defaults for a malformed or missing record: %j', stored => {
    expect(normalizePreferences(fields, stored)).toEqual({
      view: 'calendar', search: '', statuses: ['active'], programIds: [],
    });
  });

  it('preserves an intentional empty selection', () => {
    expect(preferenceOptions(['active'], ['active'])([])).toEqual([]);
  });

  it('preserves unverified IDs but removes confirmed unavailable options', () => {
    const saved = ['program-1', 'removed', null];
    expect(preferenceIds(undefined)(saved)).toEqual(['program-1', 'removed']);
    expect(preferenceIds(['program-1'])(saved)).toEqual(['program-1']);
    expect(preferenceIds([])(saved)).toEqual([]);
  });

  it('validates finite values even when dynamic options are unavailable', () => {
    const saved = ['active', 'inactive', 'removed'];
    expect(preferenceOptions(['active', 'inactive'], [], null)(saved)).toEqual(['active', 'inactive']);
    expect(preferenceOptions(['active', 'inactive'], [], ['active'])(saved)).toEqual(['active']);
  });

  it('reuses already normalized records without depending on property order', () => {
    const stored = normalizePreferences(fields, null);
    expect(normalizePreferences(fields, stored)).toBe(stored);
    const reordered = { view: 'table', search: 'hello' };
    expect(normalizePreferences({ search: fields.search, view: fields.view }, reordered)).toBe(reordered);
  });
});

describe('availableIds', () => {
  it('withholds ids while choices are unverified and lists confirmed choices otherwise', () => {
    const programs = [{ id: 'program-1' }, { id: 'program-2' }];

    expect(availableIds(programs, true)).toBeUndefined();
    expect(availableIds(programs, false)).toEqual(['program-1', 'program-2']);
    expect(availableIds(undefined, false)).toEqual([]);
  });
});
