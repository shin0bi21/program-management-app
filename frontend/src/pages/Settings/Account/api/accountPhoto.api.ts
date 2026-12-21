import { apiClient } from '../../../../http/client';
import type { AccountPhoto } from '../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';

/** Loads the signed-in user's profile photo URL. @example await getAccountPhoto() */
export function getAccountPhoto(): Promise<AccountPhoto> {
  return apiClient.get<AccountPhoto>('/accounts/me/photo');
}

/** Uploads or replaces the signed-in user's profile photo. @example await uploadAccountPhoto(file) */
export function uploadAccountPhoto(file: File): Promise<AccountPhoto> {
  const form = new FormData();
  form.append('file', file);
  return apiClient.put<AccountPhoto>('/accounts/me/photo', form);
}

/** Removes the signed-in user's profile photo. @example await deleteAccountPhoto() */
export function deleteAccountPhoto(): Promise<void> {
  return apiClient.delete('/accounts/me/photo');
}
