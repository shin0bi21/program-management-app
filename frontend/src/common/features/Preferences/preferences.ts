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

export type PreferenceRule<V = unknown> = (value: unknown) => V;
export type PreferenceRules = Record<string, PreferenceRule>;
export type InferPreferenceRules<R extends PreferenceRules> = {
  [K in keyof R]: ReturnType<R[K]>;
};

export function isPreferenceObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readPreferenceStrings(value: unknown, fallback: readonly string[]): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [...fallback];
}

export function preferenceOption<T extends string>(allowed: readonly T[], fallback: T) {
  return (value: unknown): T => (
    typeof value === 'string' && allowed.includes(value as T) ? value as T : fallback
  );
}

export function preferenceOptions<T extends string>(
  allowed: readonly T[],
  fallback: readonly T[] = [],
  available: readonly T[] | null = allowed,
) {
  return (value: unknown): T[] => readPreferenceStrings(value, fallback)
    .filter((item): item is T => allowed.includes(item as T))
    .filter(item => available === null || available.includes(item));
}

export function preferenceIds(available: readonly string[] | undefined, fallback: readonly string[] = []) {
  return (value: unknown): string[] => {
    const selected = readPreferenceStrings(value, fallback);
    return available === undefined ? selected : selected.filter(id => available.includes(id));
  };
}

export function preferenceText(fallback = '') {
  return (value: unknown) => typeof value === 'string' ? value.trim() : fallback;
}

export function equalPreferenceValues(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, index) => equalPreferenceValues(item, right[index]));
  }
  if (!isPreferenceObject(left) || !isPreferenceObject(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length
    && keys.every(key => Object.prototype.hasOwnProperty.call(right, key) && equalPreferenceValues(left[key], right[key]));
}

// Persisted JSON is untrusted. Each field repairs itself without discarding valid siblings.
export function normalizePreferences<R extends PreferenceRules>(rules: R, stored: unknown): InferPreferenceRules<R> {
  const source = isPreferenceObject(stored) ? stored : {};
  const normalized = Object.fromEntries(
    Object.entries(rules).map(([key, rule]) => [key, rule(source[key])]),
  ) as InferPreferenceRules<R>;

  return equalPreferenceValues(stored, normalized) ? stored as InferPreferenceRules<R> : normalized;
}
