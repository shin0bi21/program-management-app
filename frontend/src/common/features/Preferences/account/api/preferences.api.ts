import { apiClient } from '../../../../../http/client';
import type { RequestOptions } from '../../../../../http/client';

export type PreferenceKey =
  | 'account-filters'
  | 'youth-profile-filters'
  | 'session-filters'
  | 'hours-filters'
  | 'task-preferences'
  | 'outreach-external-leads-filters'
  | 'outreach-internal-leads-filters';

export function getPreference(key: PreferenceKey, opts?: RequestOptions): Promise<unknown> {
  return apiClient.get<unknown>(`/preferences/${key}`, opts);
}

export function setPreference<T extends object>(key: PreferenceKey, value: T): Promise<T> {
  return apiClient.put<T>(`/preferences/${key}`, value);
}
