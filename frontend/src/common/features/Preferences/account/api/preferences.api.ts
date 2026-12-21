import { apiClient } from '../../../../../http/client';
import type { RequestOptions } from '../../../../../http/client';
import type { PreferenceKey, PreferenceValue } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';

export function getPreference(key: PreferenceKey, opts?: RequestOptions): Promise<PreferenceValue | null> {
  return apiClient.get<PreferenceValue | null>(`/preferences/${key}`, opts);
}

export function setPreference(key: PreferenceKey, value: PreferenceValue): Promise<PreferenceValue> {
  return apiClient.put<PreferenceValue>(`/preferences/${key}`, value);
}
