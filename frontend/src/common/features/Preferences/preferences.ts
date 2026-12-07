import type { FilterCardValues } from '../../components/FilterCard/types';
import type { PageFilterPreferences, PageSearchPreferences } from '../../components/PageContainer/PageContainer.types';

type DefaultFilterValues<Filters extends object> = Omit<Filters, 'search'> extends FilterCardValues
  ? Omit<Filters, 'search'>
  : FilterCardValues;

export interface PagePreferences<
  Filters extends object,
  FilterValues extends FilterCardValues = DefaultFilterValues<Filters>,
> {
  ready: boolean;
  error: string | null;
  appliedFilters: Filters;
  search: PageSearchPreferences;
  filters: PageFilterPreferences<FilterValues>;
}

type PreferenceRule<V = unknown> = (value: unknown) => V;
export type PreferenceRules = Record<string, PreferenceRule>;
export type InferPreferenceRules<R extends PreferenceRules> = {
  [K in keyof R]: ReturnType<R[K]>;
};

/**
 * Checks whether a stored value is a plain object whose fields can be read by key.
 * @param value - Untrusted stored value.
 * @example isPreferenceObject({ search: 'Maya' }) // true
 */
export function isPreferenceObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;

  return !Array.isArray(value);
}

/**
 * Reads the string entries of a stored list, or copies the fallback when the value is not a list.
 * @param value - Untrusted stored value.
 * @param fallback - Values used when nothing valid was stored.
 * @example readPreferenceStrings(['a', 3], []) // ['a']
 */
function readPreferenceStrings(value: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(value)) return [...fallback];

  return value.filter((item): item is string => typeof item === 'string');
}

/**
 * Builds a rule that keeps one allowed stored option or restores the fallback.
 * @param allowed - Options the page supports.
 * @param fallback - Option used when the stored value is missing or unsupported.
 * @example preferenceOption(['calendar', 'table'], 'calendar')('list') // 'calendar'
 */
export function preferenceOption<T extends string>(allowed: readonly T[], fallback: T) {
  return (value: unknown): T => {
    if (typeof value !== 'string') return fallback;

    const option = value as T;
    return allowed.includes(option) ? option : fallback;
  };
}

/**
 * Builds a rule that keeps stored options the page supports and, when known, currently offers.
 * @param allowed - Options the page supports.
 * @param fallback - Options used when nothing was stored.
 * @param available - Options currently offered, or null while they cannot be verified.
 * @example preferenceOptions(['active', 'inactive'])(['active', 'removed']) // ['active']
 */
export function preferenceOptions<T extends string>(
  allowed: readonly T[],
  fallback: readonly T[] = [],
  available: readonly T[] | null = allowed,
) {
  return (value: unknown): T[] => {
    const stored = readPreferenceStrings(value, fallback);
    const supported = stored.filter((item): item is T => allowed.includes(item as T));
    if (available === null) return supported;

    return supported.filter(item => available.includes(item));
  };
}

/**
 * Lists reference ids a saved selection may keep, or undefined while the choices cannot be verified.
 * Unavailable choices preserve saved selections; confirmed empty choices clear them.
 * @param items - Loaded reference choices.
 * @param unavailable - Whether the choices are still loading or failed to load.
 * @example preferenceIds(availableIds(cycleData.data, cycleData.isLoading || Boolean(cycleData.error)))
 */
export function availableIds(items: readonly { id: string }[] | undefined, unavailable: boolean): string[] | undefined {
  if (unavailable) return undefined;

  const loadedItems = items ?? [];
  return loadedItems.map(item => item.id);
}

/**
 * Builds a rule that keeps stored ids, dropping ids that are no longer available once choices are known.
 * @param available - Ids currently offered, or undefined while they cannot be verified.
 * @param fallback - Ids used when nothing was stored.
 * @example preferenceIds(['program-1'])(['program-1', 'removed']) // ['program-1']
 */
export function preferenceIds(available: readonly string[] | undefined, fallback: readonly string[] = []) {
  return (value: unknown): string[] => {
    const selected = readPreferenceStrings(value, fallback);
    if (available === undefined) return selected;

    return selected.filter(id => available.includes(id));
  };
}

/**
 * Builds a rule that keeps trimmed stored text or restores the fallback.
 * @param fallback - Text used when the stored value is not a string.
 * @example preferenceText()('  workshop  ') // 'workshop'
 */
export function preferenceText(fallback = '') {
  return (value: unknown): string => {
    if (typeof value !== 'string') return fallback;

    return value.trim();
  };
}

/**
 * Compares two stored preference values by structure, recursing through lists and plain objects.
 * @param left - First value.
 * @param right - Second value.
 * @example equalPreferenceValues({ ids: ['a'] }, { ids: ['a'] }) // true
 */
export function equalPreferenceValues(left: unknown, right: unknown): boolean {
  if (left === right) return true;

  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length !== right.length) return false;

    return left.every((item, index) => equalPreferenceValues(item, right[index]));
  }

  if (!isPreferenceObject(left) || !isPreferenceObject(right)) return false;

  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;

  return keys.every(key => Object.prototype.hasOwnProperty.call(right, key) && equalPreferenceValues(left[key], right[key]));
}

/**
 * Repairs untrusted persisted preferences field by field without discarding valid siblings.
 * Returns the stored object itself when nothing changed, so unchanged preferences keep their identity.
 * @param rules - One repair rule per preference field.
 * @param stored - Persisted JSON value.
 * @example normalizePreferences({ search: preferenceText() }, { search: ' a ' }) // { search: 'a' }
 */
export function normalizePreferences<R extends PreferenceRules>(rules: R, stored: unknown): InferPreferenceRules<R> {
  const source = isPreferenceObject(stored) ? stored : {};
  const entries = Object.entries(rules).map(([key, rule]) => [key, rule(source[key])]);
  const normalized = Object.fromEntries(entries) as InferPreferenceRules<R>;
  if (equalPreferenceValues(stored, normalized)) return stored as InferPreferenceRules<R>;

  return normalized;
}
