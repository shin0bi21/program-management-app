// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  availableIds,
  isPreferenceObject,
  normalizePreferences,
  preferenceList,
  preferenceOption,
} from './preferences.utils';

const rules = {
  search: (value: unknown) => (typeof value === 'string' ? value.trim() : ''),
  ids: (value: unknown) => (Array.isArray(value) ? value.filter(id => typeof id === 'string') : []),
};

describe('normalizePreferences', () => {
  it('repairs each field independently and keeps valid siblings', () => {
    expect(normalizePreferences(rules, { search: '  workshop  ', ids: ['a', 3] })).toEqual({
      search: 'workshop', ids: ['a'],
    });
  });

  it.each([null, undefined, [], 'broken', 42])('uses every rule default for a non-record value: %j', stored => {
    expect(normalizePreferences(rules, stored)).toEqual({ search: '', ids: [] });
  });

  it('drops fields that have no rule', () => {
    expect(normalizePreferences(rules, { search: 'a', ids: [], removed: true })).toEqual({ search: 'a', ids: [] });
  });

  it('returns the stored record itself when nothing changed, whatever its property order', () => {
    const stored = { ids: ['a'], search: 'kept' };
    expect(normalizePreferences(rules, stored)).toBe(stored);
  });

  it('repairs nested records by calling itself from a field rule', () => {
    const nested = { filters: (value: unknown) => normalizePreferences(rules, value) };
    const stored = { filters: { search: 'kept', ids: ['a'] } };

    expect(normalizePreferences(nested, stored)).toBe(stored);
    expect(normalizePreferences(nested, { filters: { search: ' a ' } })).toEqual({ filters: { search: 'a', ids: [] } });
  });
});

describe('isPreferenceObject', () => {
  it.each([
    [{ search: 'a' }, true],
    [[], false],
    [null, false],
    ['text', false],
  ])('%j → %s', (value, expected) => {
    expect(isPreferenceObject(value)).toBe(expected);
  });
});

describe('preferenceOption', () => {
  const view = preferenceOption({ allowed: ['calendar', 'table'] }, 'calendar');

  it('keeps an allowed choice', () => {
    expect(view('table')).toBe('table');
  });

  it.each(['list', 42, null, undefined])('uses the fallback for %j', value => {
    expect(view(value)).toBe('calendar');
  });

  it('uses the fallback once a choice is confirmed unavailable', () => {
    const rule = preferenceOption({ available: ['program-1'] }, null);
    expect(rule('program-1')).toBe('program-1');
    expect(rule('removed')).toBeNull();
  });
});

describe('preferenceList', () => {
  it.each([null, 'a', { a: true }])('treats a non-list value as no selection: %j', value => {
    expect(preferenceList()(value)).toEqual([]);
  });

  it('keeps only text items', () => {
    expect(preferenceList()(['a', 3, null])).toEqual(['a']);
  });

  it('keeps unverified choices while availability is unknown', () => {
    expect(preferenceList({ available: undefined })(['a', 'removed'])).toEqual(['a', 'removed']);
  });

  it('removes choices no longer offered, and clears everything for a confirmed empty list', () => {
    expect(preferenceList({ available: ['a'] })(['a', 'removed'])).toEqual(['a']);
    expect(preferenceList({ available: [] })(['a'])).toEqual([]);
  });

  it('applies supported values and current availability together', () => {
    const rule = preferenceList({ allowed: ['active', 'inactive'], available: ['active'] });
    expect(rule(['active', 'inactive', 'retired'])).toEqual(['active']);
  });

  it('keeps an intentional empty selection', () => {
    expect(preferenceList({ available: ['a'] })([])).toEqual([]);
  });
});

describe('availableIds', () => {
  const items = [{ id: 'a' }, { id: 'b' }];

  it('is unknown while the source is loading or failed', () => {
    expect(availableIds(items, { isLoading: true, error: null })).toBeUndefined();
    expect(availableIds(items, { isLoading: false, error: new Error('offline') })).toBeUndefined();
  });

  it('lists loaded ids, treating no data as a confirmed empty list', () => {
    expect(availableIds(items, { isLoading: false, error: null })).toEqual(['a', 'b']);
    expect(availableIds(undefined, { isLoading: false, error: null })).toEqual([]);
  });
});
