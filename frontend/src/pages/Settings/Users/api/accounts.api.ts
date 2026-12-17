import { apiClient } from '../../../../http/client';
import type { SetAccountInput, SetAccountStatusInput } from '../../../../../../backend/src/contracts/settings/accounts/account.schemas';
import type { User } from '../types';

/** Invites a new staff account, or replaces the saved one when given its ID, and returns the saved record. @example setAccount(data, 'account-1') */
export function setAccount(data: SetAccountInput, id?: User['id']): Promise<User> {
  return id ? apiClient.put<User>(`/accounts/${id}`, data) : apiClient.post<User>('/accounts', data);
}

/** Sets an account's login access to active or inactive and returns the updated record. @example setAccountStatus('account-1', 'inactive') */
export function setAccountStatus(id: User['id'], status: SetAccountStatusInput['status']): Promise<User> {
  return apiClient.patch<User>(`/accounts/${id}/status`, { status });
}

/** Revokes a pending account invitation. @example revokeAccountInvite('account-1') */
export function revokeAccountInvite(id: User['id']): Promise<void> {
  return apiClient.delete(`/accounts/${id}`);
}
