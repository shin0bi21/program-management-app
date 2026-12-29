import { apiUrl } from '../../../http/transport';
import type { HomepageImage } from '../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';

/**
 * Points an image's URLs at the API, which serves every homepage photo, and keeps its other fields.
 * @param image - Complete image returned by a managed or public homepage endpoint.
 * @example normalizeHomepageImage(image) // imageUrl: '<api>/public/homepage/images/<id>/display'
 */
export function normalizeHomepageImage(image: HomepageImage) {
  return {
    ...image,
    imageUrl: apiUrl(image.imageUrl),
    mobileUrl: apiUrl(image.mobileUrl),
    thumbnailUrl: apiUrl(image.thumbnailUrl),
  };
}
