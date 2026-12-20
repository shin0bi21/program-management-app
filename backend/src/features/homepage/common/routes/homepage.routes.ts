import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { sendStoredFile } from '../../../../common/http/fileReply.ts';
import { readUpload } from '../../../../common/http/fileUpload.ts';
import {
  createHomepageImage,
  deleteHomepageImage,
  getHomepageImageFile,
  getManagedHomepage,
  getPublicHomepageImages,
  getPublicHomepagePrograms,
  getPublicHomepageTeam,
  reorderHomepageImages,
  setHomepageImage,
  submitPublicLead,
} from '../services/homepage.service.ts';
import {
  homepageImageFileParamsSchema,
  homepageImageParamsSchema,
  homepageImagesSchema,
  reorderHomepageImagesSchema,
  setHomepageImageSchema,
} from '../contracts/homepage.schemas.ts';
import { userPhotoFileParamsSchema } from '../../../admin/accounts/common/contracts/account.schemas.ts';
import { getUserPhotoFile } from '../../../admin/accounts/common/services/accountPhoto.service.ts';
import { homepageProgramsSchema, homepageTeamSchema, publicLeadSchema } from '../contracts/public.schemas.ts';

const IMAGE_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=31536000, immutable',
  'Cross-Origin-Resource-Policy': 'cross-origin',
};

/**
 * Unauthenticated homepage content, image files, and lead submissions under `/api/public`.
 * @example await app.register(publicHomepageRoutes, { prefix: '/api/public' });
 */
export const publicHomepageRoutes: FastifyPluginAsyncZod = async app => {
  const limited = [app.limits.general];

  app.get('/homepage/images', { preValidation: limited, schema: homepageImagesSchema }, () => getPublicHomepageImages());
  app.get('/homepage/programs', { preValidation: limited, schema: homepageProgramsSchema }, () => getPublicHomepagePrograms());
  app.get('/homepage/team', { preValidation: limited, schema: homepageTeamSchema }, () => getPublicHomepageTeam());
  app.get('/homepage/images/:imageId/file', { preValidation: limited, schema: homepageImageParamsSchema }, async (request, reply) => (
    sendStoredFile(reply, await getHomepageImageFile(request.params.imageId), { headers: IMAGE_CACHE_HEADERS })
  ));
  app.get('/homepage/images/:imageId/:variant', { preValidation: limited, schema: homepageImageFileParamsSchema }, async (request, reply) => (
    sendStoredFile(reply, await getHomepageImageFile(request.params.imageId, request.params.variant), { headers: IMAGE_CACHE_HEADERS })
  ));
  app.get('/users/:userId/photo/:variant', { preValidation: limited, schema: userPhotoFileParamsSchema }, async (request, reply) => (
    sendStoredFile(reply, await getUserPhotoFile(request.params.userId, request.params.variant), { headers: IMAGE_CACHE_HEADERS })
  ));
  app.post('/leads', { preValidation: [app.limits.strict], schema: publicLeadSchema }, async (request, reply) => {
    await submitPublicLead(request.body);
    return reply.code(201).send({ message: 'Lead submitted successfully' });
  });
};

/**
 * Managed homepage images: listing, upload, caption edits, ordering, and deletion under `/api/homepage`.
 * @example await app.register(homepageRoutes, { prefix: '/api/homepage' });
 */
const homepageRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:homepage'), app.limits.general];
  const write = [authenticate, requirePermission('write:homepage'), app.limits.general];

  app.get('/', { preValidation: read, schema: homepageImagesSchema }, () => getManagedHomepage());
  app.post('/images', { preValidation: write, schema: { response: setHomepageImageSchema.response } }, async (request, reply) => {
    const { fields, file } = await readUpload(request, setHomepageImageSchema.body);
    return reply.code(201).send(await createHomepageImage(fields, file, request.user));
  });
  app.put('/images/order', { preValidation: write, schema: reorderHomepageImagesSchema }, request => (
    reorderHomepageImages(request.body, request.user)
  ));
  app.put('/images/:imageId', { preValidation: write, schema: { ...homepageImageParamsSchema, ...setHomepageImageSchema } }, request => (
    setHomepageImage(request.params.imageId, request.body, request.user)
  ));
  app.delete('/images/:imageId', { preValidation: write, schema: homepageImageParamsSchema }, async (request, reply) => {
    await deleteHomepageImage(request.params.imageId, request.user.userId);
    return reply.code(204).send();
  });
};

export default homepageRoutes;
