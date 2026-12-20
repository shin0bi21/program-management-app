import type { PublicLeadInput, PublicLeadResult, HomepageProgram } from '../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import { apiClient } from '../../../../http/client';
import type { RequestOptions } from '../../../../http/client';
import { normalizeHomepageImage } from '../../common/homepageImage';
import type { HomepageImageList } from '../../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';

/**
 * Submits an expression of interest from the public signup form.
 * @param payload - Validated youth and contact details supplied by the visitor.
 * @example await submitPublicLead(payload) // submits interest without signing in
 */
export function submitPublicLead(
  payload: PublicLeadInput,
): Promise<PublicLeadResult> {
  return apiClient.post<PublicLeadResult>('/public/leads', payload, { auth: false });
}

/**
 * Loads public homepage images with renderable asset URLs without authentication.
 * @param opts - HTTP options and cancellation signal supplied by the query owner.
 * @example await getPublicHomepageImages({ signal }) // complete images for the public carousel
 */
export async function getPublicHomepageImages(opts: RequestOptions = {}): Promise<HomepageImageList> {
  const content = await apiClient.get<HomepageImageList>('/public/homepage/images', {
    ...opts,
    auth: false,
  });
  return { images: content.images.map(normalizeHomepageImage) };
}

/**
 * Loads the program summaries displayed on the public homepage.
 * @param opts - HTTP options and cancellation signal supplied by the query owner.
 * @example await getPublicHomepagePrograms({ signal }) // public program summaries
 */
export function getPublicHomepagePrograms(opts: RequestOptions = {}): Promise<{ programs: HomepageProgram[] }> {
  return apiClient.get<{ programs: HomepageProgram[] }>('/public/homepage/programs', {
    ...opts,
    auth: false,
  });
}
