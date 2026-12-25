import { apiClient, type RequestOptions } from '../../../../http/client';
import type { Account, AccountReferenceData, SetAccountInput, SetAccountStatusInput } from '../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';

/** Loads account role and status labels for selectors, filters, and My Account. @example getAccountReferenceData({ signal }) */
export function getAccountReferenceData(opts?: RequestOptions): Promise<AccountReferenceData> {
  return apiClient.get<AccountReferenceData>('/accounts/reference-data', opts);
}

/** Invites a new staff account, or replaces the saved one when given its ID, and returns the saved record. @example setAccount(data, 'account-1') */
export function setAccount(data: SetAccountInput, id?: Account['id']): Promise<Account> {
  return id ? apiClient.put<Account>(`/accounts/${id}`, data) : apiClient.post<Account>('/accounts', data);
}

/** Sets an account's login access to active or inactive and returns the updated record. @example setAccountStatus('account-1', 'inactive') */
export function setAccountStatus(id: Account['id'], status: SetAccountStatusInput['status']): Promise<Account> {
  return apiClient.patch<Account>(`/accounts/${id}/status`, { status });
}

/** Revokes a pending account invitation. @example revokeAccountInvite('account-1') */
export function revokeAccountInvite(id: Account['id']): Promise<void> {
  return apiClient.delete(`/accounts/${id}`);
}
