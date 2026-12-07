import { sql } from '../../../../common/db/client.ts';
import { InternalServerError } from '../../../../common/errors.ts';
import type { PreferenceKey, PreferenceValue } from '../preference.schemas.ts';
import { createRowAudit, updateRowAudit } from '../../../../common/services/auditRow.ts';

export async function getPreference(userId: string, preferenceKey: PreferenceKey): Promise<PreferenceValue | null> {
  const rows = await sql<{ value: PreferenceValue }[]>`
    SELECT value
    FROM user_preferences
    WHERE user_id = ${userId} AND preference_key = ${preferenceKey}
  `;
  return rows[0]?.value ?? null;
}

export async function setPreference(
  userId: string,
  preferenceKey: PreferenceKey,
  value: PreferenceValue,
): Promise<PreferenceValue> {
  const rows = await sql<{ value: PreferenceValue }[]>`
    INSERT INTO user_preferences ${sql({
      userId,
      preferenceKey,
      value: sql.json(value),
      ...createRowAudit(userId),
    })}
    ON CONFLICT (user_id, preference_key) DO UPDATE
    SET value = EXCLUDED.value, ${updateRowAudit(sql, userId)}
    RETURNING value
  `;
  if (!rows[0]) throw new InternalServerError('Preference save returned no record');
  return rows[0].value;
}
