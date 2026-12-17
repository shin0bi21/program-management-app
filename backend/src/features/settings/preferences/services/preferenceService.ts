import { sql } from '../../../../common/db/client.ts';
import { InternalServerError } from '../../../../common/errors.ts';
import type { PreferenceKey, PreferenceValue } from '../../../../contracts/settings/preferences/preference.schemas.ts';

/**
 * Reads one of the user's saved preferences.
 * @param userId - User who owns the preference.
 * @param preferenceKey - Preference to read.
 * @returns The saved value, or null when the user has not saved one.
 * @example await getPreference(userId, 'youth-profile-filters') // null before the first save
 */
export async function getPreference(userId: string, preferenceKey: PreferenceKey): Promise<PreferenceValue | null> {
  const rows = await sql<{ value: PreferenceValue }[]>`
    SELECT value
    FROM user_preferences
    WHERE user_id = ${userId} AND preference_key = ${preferenceKey}
  `;
  return rows[0]?.value ?? null;
}

/**
 * Saves one of the user's preferences, replacing any saved value. Preferences are not audited.
 * @param userId - User who owns the preference.
 * @param preferenceKey - Preference to save.
 * @param value - Validated value to store.
 * @returns The saved value.
 * @example await setPreference(userId, 'youth-profile-filters', value) // value
 */
export async function setPreference(
  userId: string,
  preferenceKey: PreferenceKey,
  value: PreferenceValue,
): Promise<PreferenceValue> {
  const rows = await sql<{ value: PreferenceValue }[]>`
    INSERT INTO user_preferences ${sql({ userId, preferenceKey, value: sql.json(value) })}
    ON CONFLICT (user_id, preference_key) DO UPDATE
    SET value = EXCLUDED.value
    RETURNING value
  `;
  if (!rows[0]) throw new InternalServerError('Preference save returned no record');
  return rows[0].value;
}
