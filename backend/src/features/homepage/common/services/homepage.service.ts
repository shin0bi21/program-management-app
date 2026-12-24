import path from 'path';
import { sql, type QuerySql, type TransactionSql } from '../../../../common/db/client.ts';
import { BadRequestError, ConflictError, InternalServerError, NotFoundError } from '../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type {
  HomepageImage,
  ReorderHomepageImagesInput,
  SetHomepageImageInput,
} from '../contracts/homepage.schemas.ts';
import type { HomepageProgram, HomepageTeamMember, PublicLeadInput } from '../contracts/public.schemas.ts';
import { setExternalLead } from '../../../outreach/leads/common/services/lead.service.ts';
import { transaction, setRow, deleteRow, lockRow, validateRow } from '../../../../common/services/dataService.ts';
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
} from '../../../../common/services/uploadFileService.ts';

const HOMEPAGE_IMAGE_TABLE = 'homepage_images';
const HOMEPAGE_IMAGE_NOT_FOUND = 'Homepage image not found';

type HomepageImageVariant = 'original' | 'thumbnail' | 'mobile' | 'display';

interface HomepageProgramRow {
  programId: string;
  program: string;
  programDescription: string | null;
  enrollmentRequired: boolean;
  minAge: number | null;
  maxAge: number | null;
  sessionId: string | null;
  sessionTitle: string | null;
  sessionDate: string | null;
}

/**
 * Lists homepage photos and their variant URLs in display order.
 * @example await getPublicHomepageImages() // public image rows
 */
export async function getPublicHomepageImages() {
  return { images: await readHomepageImages() };
}

/**
 * Lists all public programs with up to three upcoming sessions each.
 * @example await getPublicHomepagePrograms() // programs in age order
 */
export async function getPublicHomepagePrograms() {
  return { programs: await readHomepagePrograms() };
}

/**
 * Lists staff members marked for display on the public homepage team section.
 * Photos point to the shared user photo endpoint when a user has uploaded one.
 * @example await getPublicHomepageTeam() // ordered team members
 */
export async function getPublicHomepageTeam(): Promise<{ members: HomepageTeamMember[] }> {
  const rows = await sql<{
    userId: string;
    name: string;
    role: string | null;
    badge: string | null;
    education: string | null;
    school: string | null;
    bio: string | null;
    photoFileId: string | null;
  }[]>`
    SELECT
      u.id AS user_id,
      u.first_name AS name,
      sp.title AS role,
      sp.badge,
      sp.education,
      sp.school,
      sp.bio,
      u.photo_file_id
    FROM staff_profiles sp
    INNER JOIN users u ON u.id = sp.user_id
    WHERE sp.show_on_homepage = TRUE
    ORDER BY sp.display_order, u.first_name, u.id
  `;

  return {
    members: rows.map(row => ({
      userId: row.userId,
      name: row.name,
      role: row.role ?? 'Staff',
      badge: row.badge,
      education: row.education,
      school: row.school,
      bio: row.bio,
      imageUrl: row.photoFileId ? `/public/users/${row.userId}/photo/display?v=${row.photoFileId}` : null,
      mobileUrl: row.photoFileId ? `/public/users/${row.userId}/photo/mobile?v=${row.photoFileId}` : null,
    })),
  };
}

/**
 * Lists complete image rows for authorized homepage managers.
 * @example await getManagedHomepage() // the same image shape as the public list
 */
export async function getManagedHomepage() {
  return { images: await readHomepageImages() };
}

/**
 * Resolves an image file, using the original when a generated variant is unavailable.
 * @param imageId - Image whose stored upload should be served; missing uploads are 404.
 * @param variant - Requested image size; omitted for the original.
 * @example await getHomepageImageFile(imageId, 'thumbnail') // local thumbnail path or original fallback
 */
export async function getHomepageImageFile(
  imageId: string,
  variant: HomepageImageVariant = 'original',
) {
  // 1. Find the stored original upload.
  const [row] = await sql<{ storageKey: string | null }[]>`
    SELECT f.storage_key
    FROM homepage_images hi
    LEFT JOIN files f ON f.id = hi.file_id
    WHERE hi.id = ${imageId}
  `;
  if (!row?.storageKey) {
    throw new NotFoundError('Homepage image file not found');
  }

  // 2. Serve the original directly or lazily generate and cache the requested variant.
  if (variant === 'original') return resolveUploadPath(row.storageKey);
  return getOrCreateImageVariant(row.storageKey, variant);
}

/**
 * Saves a validated public form submission as a lead from its submitter.
 * @param data - Validated youth and contact details, including the submitter relationship.
 * @example await submitPublicLead(data) // saves the youth details and contact
 */
export async function submitPublicLead({ submittedByRole, website: _website, ...lead }: PublicLeadInput) {
  return setExternalLead(lead, submittedByRole);
}

/**
 * Stores an uploaded original and three WebP variants, then returns the complete saved image.
 * Removes written files if upload persistence fails. Callers authorize homepage writes.
 * @param data - Validated caption used for both the caption and accessible alt text.
 * @param file - In-memory JPEG, PNG, or WebP upload; omission or invalid bytes are 400.
 * @param user - Authorized user recorded as creator and updater.
 * @example await createHomepageImage(data, file, user) // complete row with generated URLs
 */
export async function createHomepageImage(
  data: SetHomepageImageInput,
  file: UploadedFile | undefined,
  user: AccessTokenPayload,
) {
  // 1. Validate the uploaded image type and bytes.
  const extension = await validateImageUpload(file, 'image');
  const validatedFile = file!;

  // 2. Store the original file and its records; variants are generated and cached on demand.
  const storageKey = createStorageKey('homepage', extension);
  try {
    await writeUploadFile(storageKey, validatedFile.buffer);
    return await transaction(user.userId, async trx => {
      // Lock the table so two uploads at once cannot take the same position.
      await trx`LOCK TABLE homepage_images IN SHARE ROW EXCLUSIVE MODE`;
      const [orderRow] = await trx<{ displayOrder: number }[]>`
        SELECT COALESCE(MAX(display_order), -1) + 1 AS display_order
        FROM homepage_images
      `;
      const displayOrder = orderRow?.displayOrder ?? 0;
      const fileId = await insertFileRecord(trx, {
        storageKey,
        filename: validatedFile.filename,
        mimeType: validatedFile.mimetype,
        fileSize: validatedFile.size,
        createdBy: user.userId,
      });
      const row = await setRow(trx, HOMEPAGE_IMAGE_TABLE, {
        fileId,
        altText: data.caption,
        caption: data.caption,
        displayOrder,
      });

      return validateRow(await getHomepageImageRows(trx`image.id = ${row.id}`, trx), HOMEPAGE_IMAGE_TABLE);
    });
  } catch (error) {
    await removeUploadFiles([storageKey]);
    throw error;
  }
}

/**
 * Updates the caption and alt text and returns the complete saved image; missing images are 404.
 * @param imageId - Image whose saved caption and alt text change.
 * @param data - Validated replacement caption.
 * @param user - Authorized user recorded on the update.
 * @example await setHomepageImage(imageId, { caption: 'Youth workshop.' }, user) // complete updated row
 */
export async function setHomepageImage(imageId: string, data: SetHomepageImageInput, user: AccessTokenPayload) {
  return transaction(user.userId, async trx => {
    await lockHomepageImage(trx, imageId);
    await setRow(trx, HOMEPAGE_IMAGE_TABLE, { altText: data.caption, caption: data.caption }, imageId);
    return validateRow(await getHomepageImageRows(trx`image.id = ${imageId}`, trx), HOMEPAGE_IMAGE_TABLE);
  });
}

/**
 * Replaces display order atomically after checking that every homepage image is included.
 * @param imageIds - Complete, distinct list of image IDs in the requested order.
 * @param user - Authorized user recorded as updater.
 * @example await reorderHomepageImages({ imageIds }, user) // saved image IDs in the requested order
 */
export async function reorderHomepageImages({ imageIds }: ReorderHomepageImagesInput, user: AccessTokenPayload) {
  return transaction(user.userId, async trx => {
    // 1. Lock the image set and require its complete ordering.
    await trx`LOCK TABLE homepage_images IN SHARE ROW EXCLUSIVE MODE`;
    const [countRow] = await trx<{ count: number }[]>`
      SELECT COUNT(*)::int AS count
      FROM homepage_images
    `;
    if (countRow?.count !== imageIds.length) {
      throw new ConflictError('Image order must include every homepage image');
    }

    // 2. Save the requested positions and reject unavailable IDs.
    const rows = await trx`
      UPDATE homepage_images image
      SET
        display_order = ordered.display_order
      FROM (
        SELECT image_id, (ordinality - 1)::int AS display_order
        FROM unnest(${trx.array(imageIds)}::uuid[]) WITH ORDINALITY AS item(image_id, ordinality)
      ) ordered
      WHERE image.id = ordered.image_id
      RETURNING image.id
    `;
    if (rows.length !== imageIds.length) {
      throw new BadRequestError('Image order contains an unknown image');
    }
    return { imageIds };
  });
}

/**
 * Deletes an image and its files, putting the files back if the database deletion fails.
 * @param imageId - Existing image to remove with its uploaded files.
 * @param userId - Authorized user recorded on the deletion.
 * @example await deleteHomepageImage(imageId, userId) // removes the original and generated variants
 */
export async function deleteHomepageImage(imageId: string, userId: string) {
  // 1. Move the image files aside while the record is locked, and restore them if the deletion fails.
  const quarantined: Array<QuarantinedUpload | null> = [];
  let deletedStorageKey: string | null = null;
  try {
    await transaction(userId, async trx => {
      const previous = await lockHomepageImage(trx, imageId, () => trx<{ id: string; fileId: string | null; storageKey: string | null }[]>`
        SELECT hi.id, hi.file_id, f.storage_key
        FROM homepage_images hi
        LEFT JOIN files f ON f.id = hi.file_id
        WHERE hi.id = ${imageId}
      `);

      deletedStorageKey = previous.storageKey;
      if (previous.storageKey) {
        const keys = [
          previous.storageKey,
          variantStorageKey(previous.storageKey, 'thumbnail'),
          variantStorageKey(previous.storageKey, 'mobile'),
          variantStorageKey(previous.storageKey, 'display'),
        ];
        for (const key of keys) {
          quarantined.push(await quarantineUpload(resolveUploadPath(key)));
        }
      }

      await deleteRow(trx, HOMEPAGE_IMAGE_TABLE, previous.id);
      if (previous.fileId) await deleteFileRecord(trx, previous.fileId);
    });
  } catch (error) {
    await Promise.all(quarantined.map(restoreQuarantinedUpload));
    throw error;
  }

  // 2. Remove the moved files and any cached variants once the deletion has committed.
  await Promise.all(quarantined.map(finalizeQuarantinedUpload));
  if (deletedStorageKey) await removeImageVariantCache(deletedStorageKey);
}

/**
 * Reads the complete public and managed image list in its saved display order.
 * @example await readHomepageImages() // includes variant URLs and saved captions
 */
function readHomepageImages() {
  return sql<HomepageImage[]>`
    ${getHomepageImageRows()}
    ORDER BY image.display_order, image.created_at
  `;
}

/**
 * Builds the storage key for a generated WebP variant beside its original upload.
 * @example variantStorageKey('homepage/abc.png', 'thumbnail') // 'homepage/abc-thumbnail.webp'
 */
function variantStorageKey(storageKey: string, variant: ImageVariant): string {
  const parsed = path.posix.parse(storageKey);
  return path.posix.join(parsed.dir, `${parsed.name}-${variant}.webp`);
}

/**
 * Groups each public program with its next three noncancelled sessions in age order.
 * @example await readHomepagePrograms() // includes programs with no upcoming sessions
 */
async function readHomepagePrograms() {
  // 1. Load programs with their next three sessions.
  const rows = await sql<HomepageProgramRow[]>`
    WITH ranked_sessions AS (
      SELECT
        session.program_id,
        session.id AS session_id,
        session.title AS session_title,
        session.date AS session_date,
        session.start_time AS session_start_time,
        ROW_NUMBER() OVER (
          PARTITION BY session.program_id
          ORDER BY session.date, session.start_time, session.id
        ) AS program_session_order
      FROM program_sessions session
      WHERE session.date >= CURRENT_DATE
        AND session.cancelled_at IS NULL
    )
    SELECT
      program.id AS program_id,
      program.title AS program,
      program.description AS program_description,
      program.enrollment_required,
      program.min_age,
      program.max_age,

      ranked.session_id,
      ranked.session_title,
      ranked.session_date
    FROM programs program
    LEFT JOIN ranked_sessions ranked
      ON ranked.program_id = program.id
      AND ranked.program_session_order <= 3
    WHERE program.type = 'youth'
    ORDER BY
      program.min_age ASC NULLS FIRST,
      program.title,
      ranked.session_date,
      ranked.session_start_time,
      ranked.session_id
  `;

  // 2. Group session rows under each program, retaining empty programs.
  const programs = new Map<string, HomepageProgram>();

  for (const row of rows) {
    let program = programs.get(row.programId);
    if (!program) {
      program = {
        id: row.programId,
        title: row.program,
        description: row.programDescription,
        enrollmentRequired: row.enrollmentRequired,
        minAge: row.minAge,
        maxAge: row.maxAge,
        sessions: [],
      };
      programs.set(row.programId, program);
    }

    if (row.sessionId === null) continue;
    if (row.sessionTitle === null || row.sessionDate === null) {
      throw new InternalServerError('Homepage session is missing required data');
    }

    program.sessions.push({
      id: row.sessionId,
      title: row.sessionTitle,
      date: row.sessionDate,
    });
  }

  return [...programs.values()];
}

/**
 * Builds complete homepage image rows for public lists, management, and save responses.
 * @param appliedFilters - SQL conditions using the image alias.
 * @param query - Database client; pass trx to read inside an existing transaction.
 * @example getHomepageImageRows(sql`image.id = ${imageId}`) // complete saved image
 */
export function getHomepageImageRows(appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  return query<HomepageImage[]>`
    SELECT
      image.id,
      image.alt_text,
      image.caption,
      image.display_order,
      image.created_at,

      ${imageVariantUrlSql('display', query)} AS image_url,
      ${imageVariantUrlSql('mobile', query)} AS mobile_url,
      ${imageVariantUrlSql('thumbnail', query)} AS thumbnail_url
    FROM homepage_images image
    WHERE ${appliedFilters}
  `;
}

/**
 * Supplies a variant URL for a seeded public asset or an uploaded image.
 * @param variant - Generated WebP size to link; display is the main image URL.
 * @param query - Database client used for SQL fragment interpolation.
 * @example imageVariantUrlSql('mobile') // public asset suffix or uploaded-image route
 */
function imageVariantUrlSql(variant: 'thumbnail' | 'mobile' | 'display', query: QuerySql = sql) {
  return query`
    CASE
      WHEN image.public_path IS NOT NULL THEN regexp_replace(
        image.public_path,
        '[.][^./]+$',
        ${`-${variant}.webp`}
      )
      ELSE '/public/homepage/images/' || image.id::text || '/' || ${variant}
    END
  `;
}

/**
 * Locks and reads one homepage image; missing rows are 404.
 * @example const image = await lockHomepageImage(trx, imageId)
 */
function lockHomepageImage(trx: TransactionSql, imageId: string): Promise<HomepageImage>;
function lockHomepageImage<Row>(
  trx: TransactionSql,
  imageId: string,
  read: () => PromiseLike<Row[]>,
): Promise<Row>;
function lockHomepageImage<Row>(
  trx: TransactionSql,
  imageId: string,
  read?: () => PromiseLike<Row[]>,
) {
  if (read) return lockRow(trx, HOMEPAGE_IMAGE_TABLE, imageId, read, HOMEPAGE_IMAGE_NOT_FOUND);
  return lockRow(
    trx,
    HOMEPAGE_IMAGE_TABLE,
    imageId,
    () => getHomepageImageRows(trx`image.id = ${imageId}`, trx),
    HOMEPAGE_IMAGE_NOT_FOUND,
  );
}
