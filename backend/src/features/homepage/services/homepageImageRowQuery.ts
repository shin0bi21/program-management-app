import { sql } from '../../../common/db/client.ts';
import type { HomepageImages } from '../../../common/types/database.ts';
import type { DbRow } from '../../../common/types/db.ts';

export type HomepageImageRow = DbRow<Pick<HomepageImages,
  'id' | 'alt_text' | 'caption' | 'display_order' | 'created_at'
>> & {
  imageUrl: string;
  mobileUrl: string;
  thumbnailUrl: string;
};

/**
 * Builds complete homepage image rows for public lists, management, and save responses.
 * @param appliedFilters - SQL conditions using the image alias.
 * @param query - Database client; pass trx to read inside an existing transaction.
 * @example getHomepageImageRows(sql`image.id = ${imageId}`) // complete saved image
 */
export function getHomepageImageRows(appliedFilters = sql`TRUE`, query = sql) {
  return query<HomepageImageRow[]>`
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
function imageVariantUrlSql(variant: 'thumbnail' | 'mobile' | 'display', query = sql) {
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
