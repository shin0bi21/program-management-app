import { sql } from '../../../../../common/db/client.ts';
import { NotFoundError } from '../../../../../common/errors.ts';
import { transaction } from '../../../../../common/services/dataService.ts';
import {
  createStorageKey,
  deleteFileRecord,
  finalizeQuarantinedUpload,
  getOrCreateImageVariant,
  insertFileRecord,
  quarantineUpload,
  removeImageVariantCache,
  removeUploadFiles,
  resolveUploadPath,
  restoreQuarantinedUpload,
  validateImageUpload,
  writeUploadFile,
  type ImageVariant,
  type QuarantinedUpload,
  type UploadedFile,
} from '../../../../../common/services/uploadFileService.ts';
import type { AccountPhoto } from '../contracts/account.schemas.ts';

/**
 * Returns the public, cache-busted URL for a user's profile photo, or null when none is set.
 * @example await getUserPhoto(userId) // { photoUrl: '/public/users/<id>/photo/display?v=<fileId>' }
 */
export async function getUserPhoto(userId: string): Promise<AccountPhoto> {
  const [row] = await sql<{ photoFileId: string | null }[]>`
    SELECT photo_file_id
    FROM users
    WHERE id = ${userId}
  `;
  if (!row) throw new NotFoundError('Account not found');
  return { photoUrl: buildPhotoUrl(userId, row.photoFileId) };
}

/**
 * Resolves a user's profile photo file path, generating and caching the requested variant on demand.
 * @param userId - User whose photo is requested; missing users or photos are 404.
 * @param variant - Image size (`original`, `thumbnail`, `mobile`, or `display`).
 * @example await getUserPhotoFile(userId, 'thumbnail')
 */
export async function getUserPhotoFile(
  userId: string,
  variant: 'original' | ImageVariant = 'display',
): Promise<string> {
  const [row] = await sql<{ storageKey: string | null }[]>`
    SELECT f.storage_key
    FROM users u
    LEFT JOIN files f ON f.id = u.photo_file_id
    WHERE u.id = ${userId}
  `;
  if (!row?.storageKey) throw new NotFoundError('User photo not found');
  if (variant === 'original') return resolveUploadPath(row.storageKey);
  return getOrCreateImageVariant(row.storageKey, variant);
}

/**
 * Validates and replaces a user's profile photo, removing the previous file and cached variants after commit.
 * @param userId - Signed-in user whose photo is being updated.
 * @param file - In-memory JPEG, PNG, or WebP upload; omission or invalid bytes are 400.
 * @example await setUserPhoto(userId, file) // { photoUrl: '/public/users/<id>/photo/display?v=<newFileId>' }
 */
export async function setUserPhoto(userId: string, file: UploadedFile | undefined): Promise<AccountPhoto> {
  const extension = await validateImageUpload(file, 'photo');
  const validatedFile = file!;

  const storageKey = createStorageKey('users', extension);
  let previousQuarantined: QuarantinedUpload | null = null;
  let previousStorageKey: string | null = null;

  try {
    await writeUploadFile(storageKey, validatedFile.buffer);
    const fileId = await transaction(userId, async trx => {
      const [previous] = await trx<{ photoFileId: string | null; storageKey: string | null }[]>`
        SELECT u.photo_file_id, f.storage_key
        FROM users u
        LEFT JOIN files f ON f.id = u.photo_file_id
        WHERE u.id = ${userId}
        FOR UPDATE OF u
      `;
      if (!previous) throw new NotFoundError('Account not found');

      const newFileId = await insertFileRecord(trx, {
        storageKey,
        filename: validatedFile.filename,
        mimeType: validatedFile.mimetype,
        fileSize: validatedFile.size,
        createdBy: userId,
      });
      await trx`
        UPDATE users
        SET photo_file_id = ${newFileId}
        WHERE id = ${userId}
      `;
      if (previous.photoFileId) {
        previousStorageKey = previous.storageKey;
        if (previous.storageKey) {
          previousQuarantined = await quarantineUpload(resolveUploadPath(previous.storageKey));
        }
        await deleteFileRecord(trx, previous.photoFileId);
      }
      return newFileId;
    });

    await finalizeQuarantinedUpload(previousQuarantined);
    if (previousStorageKey) await removeImageVariantCache(previousStorageKey);
    return { photoUrl: buildPhotoUrl(userId, fileId) };
  } catch (error) {
    await restoreQuarantinedUpload(previousQuarantined);
    await removeUploadFiles([storageKey]);
    throw error;
  }
}

/**
 * Clears a user's profile photo and removes its stored file and cached variants after commit.
 * @param userId - Signed-in user whose photo is being removed.
 * @example await deleteUserPhoto(userId)
 */
export async function deleteUserPhoto(userId: string): Promise<void> {
  let quarantined: QuarantinedUpload | null = null;
  let deletedStorageKey: string | null = null;

  try {
    await transaction(userId, async trx => {
      const [previous] = await trx<{ photoFileId: string | null; storageKey: string | null }[]>`
        SELECT u.photo_file_id, f.storage_key
        FROM users u
        LEFT JOIN files f ON f.id = u.photo_file_id
        WHERE u.id = ${userId}
        FOR UPDATE OF u
      `;
      if (!previous) throw new NotFoundError('Account not found');
      if (!previous.photoFileId) return;

      deletedStorageKey = previous.storageKey;
      if (previous.storageKey) {
        quarantined = await quarantineUpload(resolveUploadPath(previous.storageKey));
      }
      await trx`
        UPDATE users
        SET photo_file_id = NULL
        WHERE id = ${userId}
      `;
      await deleteFileRecord(trx, previous.photoFileId);
    });
  } catch (error) {
    await restoreQuarantinedUpload(quarantined);
    throw error;
  }

  await finalizeQuarantinedUpload(quarantined);
  if (deletedStorageKey) await removeImageVariantCache(deletedStorageKey);
}

/** Formats the versioned public URL for a user's profile photo. */
function buildPhotoUrl(userId: string, photoFileId: string | null): string | null {
  return photoFileId ? `/public/users/${userId}/photo/display?v=${photoFileId}` : null;
}
