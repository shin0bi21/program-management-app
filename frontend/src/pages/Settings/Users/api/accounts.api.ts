import { apiClient } from '../../../../http/client';
import type { User } from '../types';

/** Invites a new staff account or updates an existing one and returns the saved record. @example setAccount(data, 'account-1') */
export function setAccount(data: Partial<User>, id?: User['id']): Promise<User> {
  return apiClient.post<User>('/accounts', id ? { id, ...data } : data);
}

/** Toggles an account's active/inactive login access and returns the updated record. @example toggleAccountStatus('account-1') */
export function toggleAccountStatus(id: User['id']): Promise<User> {
  return apiClient.patch<User>(`/accounts/${id}`);
}

/** Revokes a pending account invitation. @example revokeAccountInvite('account-1') */
export function revokeAccountInvite(id: User['id']): Promise<void> {
  return apiClient.delete(`/accounts/${id}`);
}
