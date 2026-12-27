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
 * Compares two stored preference values by structure, recursing through lists and plain objects.
 * @param left - First value.
 * @param right - Second value.
 * @example equalPreferenceValues({ ids: ['a'] }, { ids: ['a'] }) // true
 */
function equalPreferenceValues(left: unknown, right: unknown): boolean {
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
 * Repairs an untrusted stored record field by field without discarding valid siblings.
 * Every preference store repairs through this one function; a nested record repairs by calling it from its field rule.
 * Returns the stored object itself when nothing changed, so unchanged preferences keep their identity.
 * @param rules - One repair rule per preference field.
 * @param stored - Persisted JSON value.
 * @example normalizePreferences({ search: trimText }, { search: ' a ' }) // { search: 'a' }
 */
export function normalizePreferences<R extends PreferenceRules>(rules: R, stored: unknown) {
  const source = isPreferenceObject(stored) ? stored : {};
  const entries = Object.entries(rules).map(([key, rule]) => [key, rule(source[key])]);
  const normalized = Object.fromEntries(entries) as InferPreferenceRules<R>;
  if (equalPreferenceValues(stored, normalized)) return stored as InferPreferenceRules<R>;

  return normalized;
}

interface PreferenceChoices<T extends string> {
  /** Values the code supports, such as a contract enum or sort keys; omit for record IDs. */
  allowed?: readonly T[];
  /** Choices currently offered, or undefined while they cannot be verified. */
  available?: readonly string[];
}

/**
 * Checks one stored value against the supported values and, once known, the choices still offered.
 * Option and list rules both clean values through this check.
 * @example isChoice('active', { allowed: ['active'] }) // true
 */
function isChoice<T extends string>(value: unknown, { allowed, available }: PreferenceChoices<T>): value is T {
  if (typeof value !== 'string') return false;
  if (allowed !== undefined && !allowed.includes(value as T)) return false;

  return available === undefined || available.includes(value);
}

/**
 * Builds a rule that keeps one saved choice, or returns the fallback for anything else.
 * @param choices - Supported values and the choices currently offered.
 * @param fallback - Value used when the saved choice is missing, unsupported, or no longer offered.
 * @example preferenceOption({ allowed: ['calendar', 'table'] }, 'calendar')('list') // 'calendar'
 * @example preferenceOption({ allowed: sortKeys }, null)('status') // 'status' when status is a sort key
 */
export function preferenceOption<T extends string, F>(choices: PreferenceChoices<T>, fallback: F) {
  return (value: unknown): T | F => (isChoice(value, choices) ? value : fallback);
}

/**
 * Builds a rule that keeps the saved choices that pass the same check as preferenceOption.
 * Unverified choices keep saved selections; a confirmed empty list clears them. Non-list values become no selection.
 * @param choices - Supported values and the choices currently offered.
 * @example preferenceList({ available: ['program-1'] })(['program-1', 'removed']) // ['program-1']
 * @example preferenceList({ allowed: ['active', 'inactive'] })(['active', 'retired']) // ['active']
 */
export function preferenceList<T extends string = string>(choices: PreferenceChoices<T> = {}) {
  return (value: unknown): T[] => {
    if (!Array.isArray(value)) return [];

    return value.filter((item): item is T => isChoice(item, choices));
  };
}

/**
 * Lists the IDs a saved choice may keep, or undefined while the source is loading or failed.
 * @param items - Loaded choices from the source.
 * @param source - The query that loads those choices.
 * @example preferenceList({ available: availableIds(cycleData.data, cycleData) })
 */
export function availableIds(
  items: readonly { id: string }[] | undefined,
  source: { isLoading: boolean; error: unknown },
) {
  if (source.isLoading || source.error) return undefined;

  return (items ?? []).map(item => item.id);
}
