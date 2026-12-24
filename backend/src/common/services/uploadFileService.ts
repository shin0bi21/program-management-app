import crypto from 'crypto';
import { access, mkdir, rename, unlink, writeFile } from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import type { TransactionSql } from '../db/client.ts';
import { BadRequestError, errorForLog, InternalServerError } from '../errors.ts';

const uploadRoot = path.resolve(process.env.UPLOAD_ROOT ?? path.join(process.cwd(), 'uploads'));
const variantCacheRoot = path.join(uploadRoot, '.cache');

export const IMAGE_MIME_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

export const IMAGE_VARIANTS = {
  thumbnail: { width: 320, quality: 76 },
  mobile: { width: 768, quality: 78 },
  display: { width: 1600, quality: 82 },
} as const;

export type ImageVariant = keyof typeof IMAGE_VARIANTS;

/** A single uploaded file held in memory, independent of the HTTP framework. */
export interface UploadedFile {
  filename: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** A file moved aside until its owning database mutation commits or rolls back. */
export interface QuarantinedUpload {
  originalPath: string;
  quarantinePath: string;
}

/**
 * Generates a prefixed storage key inside a logical bucket folder (e.g. `sessions/<uuid>.pdf`).
 * @param bucket - Folder prefix inside `UPLOAD_ROOT`.
 * @param extension - Validated file extension including the leading dot.
 * @example createStorageKey('sessions', '.pdf') // 'sessions/7c9e6679-7425-40de-944b-e07fc1f90ae7.pdf'
 */
export function createStorageKey(bucket: string, extension: string): string {
  return `${bucket}/${crypto.randomUUID()}${extension}`;
}

/**
 * Resolves a storage key under `UPLOAD_ROOT` and rejects paths that escape it.
 * @param storageKey - Relative key stored in `files.storage_key`.
 * @example resolveUploadPath('sessions/abc.pdf') // '/app/uploads/sessions/abc.pdf'
 */
export function resolveUploadPath(storageKey: string): string {
  const resolved = path.resolve(uploadRoot, storageKey);
  if (resolved !== uploadRoot && !resolved.startsWith(`${uploadRoot}${path.sep}`)) {
    throw new BadRequestError('Invalid file storage key');
  }
  return resolved;
}

/**
 * Validates that an uploaded file is a supported, decodable image and returns its extension.
 * @param file - Optional uploaded file from `readUpload`.
 * @param label - Human-readable noun used in error messages (e.g. `'photo'` or `'image'`).
 * @example const extension = await validateImageUpload(file, 'photo') // '.png'
 */
export async function validateImageUpload(file: UploadedFile | undefined, label: 'image' | 'photo'): Promise<string> {
  if (!file) throw new BadRequestError(`A${label === 'image' ? 'n image' : ' photo'} file is required`);
  const extension = IMAGE_MIME_TYPES.get(file.mimetype);
  if (!extension) {
    const noun = label === 'image' ? 'Image' : 'Photo';
    throw new BadRequestError(`${noun} must be a JPEG, PNG, or WebP file`);
  }
  await assertValidImage(file.buffer);
  return extension;
}

/**
 * Validates that an uploaded buffer can be decoded as a supported image before saving it.
 * @param buffer - Raw uploaded image bytes.
 * @example await assertValidImage(file.buffer)
 */
export async function assertValidImage(buffer: Buffer): Promise<void> {
  try {
    await sharp(buffer, { failOn: 'warning' }).metadata();
  } catch {
    throw new BadRequestError('Image file is invalid or unsupported');
  }
}

/**
 * Returns a cached WebP variant for a stored original image, generating it on first request.
 * Writes through a temp file and atomic rename so concurrent first requests stay safe.
 * Falls back to the original path if the variant cannot be generated.
 * @param storageKey - Relative key of the original image stored in `files.storage_key`.
 * @param variant - Allowlisted responsive image size (`thumbnail`, `mobile`, or `display`).
 * @example await getOrCreateImageVariant('homepage/abc.png', 'mobile')
 */
export async function getOrCreateImageVariant(storageKey: string, variant: ImageVariant): Promise<string> {
  const originalPath = resolveUploadPath(storageKey);
  const cachedPath = variantCachePath(storageKey, variant);

  try {
    await access(cachedPath);
    return cachedPath;
  } catch {
    // Generate lazily on first request.
  }

  const { width, quality } = IMAGE_VARIANTS[variant];
  const tempPath = `${cachedPath}.${crypto.randomUUID()}.tmp`;
  try {
    await mkdir(path.dirname(cachedPath), { recursive: true });
    const rendered = await sharp(originalPath, { failOn: 'warning' })
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality })
      .toBuffer();
    await writeFile(tempPath, rendered);
    await rename(tempPath, cachedPath);
    return cachedPath;
  } catch {
    await unlink(tempPath).catch(() => {});
    return originalPath;
  }
}

/**
 * Best-effort removal of cached WebP variants for a deleted original image.
 * @param storageKey - Storage key of the original image being removed.
 * @example await removeImageVariantCache('homepage/abc.png')
 */
export async function removeImageVariantCache(storageKey: string): Promise<void> {
  const variants = Object.keys(IMAGE_VARIANTS) as ImageVariant[];
  await Promise.all(variants.map(variant => unlink(variantCachePath(storageKey, variant)).catch(() => {})));
}

/**
 * Writes a new file exclusively at `storageKey`, creating its parent directory as needed.
 * @param storageKey - Relative key stored in `files.storage_key`.
 * @param buffer - Raw file bytes to write.
 * @example await writeUploadFile('sessions/abc.pdf', buffer)
 */
export async function writeUploadFile(storageKey: string, buffer: Buffer): Promise<string> {
  const filePath = resolveUploadPath(storageKey);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, buffer, { flag: 'wx' });
  return filePath;
}

/**
 * Best-effort removal of newly written files when a database save fails.
 * @param storageKeys - Storage keys created before the failure.
 * @example await removeUploadFiles(['homepage/abc.webp'])
 */
export async function removeUploadFiles(storageKeys: string[]): Promise<void> {
  await Promise.all(storageKeys.map(key => unlink(resolveUploadPath(key)).catch(() => {})));
}

/**
 * Inserts a metadata record into `files` inside the caller's transaction.
 * @param trx - Active transaction joining the owning domain write.
 * @param file - Storage key and validated upload metadata.
 * @returns The created `files.id`.
 * @example const fileId = await insertFileRecord(trx, { storageKey, filename, mimeType, fileSize, createdBy })
 */
export async function insertFileRecord(
  trx: TransactionSql,
  file: {
    storageKey: string;
    filename: string;
    mimeType: string;
    fileSize: number;
    createdBy: string;
  },
): Promise<string> {
  const [written] = await trx<{ id: string }[]>`
    INSERT INTO files ${trx(file)}
    RETURNING id
  `;
  if (!written) throw new InternalServerError('File record creation returned no record');
  return written.id;
}

/**
 * Deletes a `files` record inside the caller's transaction after its owner row is removed.
 * @param trx - Active transaction joining the owning domain delete.
 * @param fileId - ID of the `files` record to delete.
 * @example await deleteFileRecord(trx, previous.fileId)
 */
export async function deleteFileRecord(trx: TransactionSql, fileId: string): Promise<void> {
  await trx`DELETE FROM files WHERE id = ${fileId}`;
}

export async function quarantineUpload(filePath: string): Promise<QuarantinedUpload | null> {
  const quarantineRoot = path.join(path.dirname(filePath), '.trash');
  const quarantinePath = path.join(quarantineRoot, `${crypto.randomUUID()}-${path.basename(filePath)}`);
  await mkdir(quarantineRoot, { recursive: true });
  try {
    await rename(filePath, quarantinePath);
    return { originalPath: filePath, quarantinePath };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export async function restoreQuarantinedUpload(file: QuarantinedUpload | null) {
  if (!file) return;
  await rename(file.quarantinePath, file.originalPath);
}

export async function finalizeQuarantinedUpload(file: QuarantinedUpload | null) {
  if (!file) return;
  try {
    await unlink(file.quarantinePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('[UploadCleanup] Error removing quarantined file', errorForLog(error as Error));
    }
  }
}

/**
 * Builds the cache path for one derived WebP variant under `UPLOAD_ROOT/.cache`.
 * @example variantCachePath('homepage/abc.png', 'mobile') // '/app/uploads/.cache/homepage/abc-mobile.webp'
 */
function variantCachePath(storageKey: string, variant: ImageVariant): string {
  const parsed = path.posix.parse(storageKey);
  return path.join(variantCacheRoot, parsed.dir, `${parsed.name}-${variant}.webp`);
}
