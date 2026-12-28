import { apiClient } from '../../../../http/client';
import { uploadFormData } from '../../../../http/upload';
import type { AccountPhoto } from '../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';

/** Loads the signed-in user's profile photo URL. @example await getAccountPhoto() */
export function getAccountPhoto(): Promise<AccountPhoto> {
  return apiClient.get<AccountPhoto>('/accounts/me/photo');
}

/** Uploads or replaces the signed-in user's profile photo. @example await uploadAccountPhoto(file) */
export function uploadAccountPhoto(file: File): Promise<AccountPhoto> {
  return apiClient.put<AccountPhoto>('/accounts/me/photo', uploadFormData(file));
}

/** Removes the signed-in user's profile photo. @example await deleteAccountPhoto() */
export function deleteAccountPhoto(): Promise<void> {
  return apiClient.delete('/accounts/me/photo');
}
