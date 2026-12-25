import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { readUpload } from '../../../../common/http/fileUpload.ts';
import {
  createHomepageImage,
  deleteHomepageImage,
  getManagedHomepage,
  reorderHomepageImages,
  setHomepageImage,
} from '../services/homepage.service.ts';
import {
  homepageImageParamsSchema,
  homepageImagesSchema,
  reorderHomepageImagesSchema,
  setHomepageImageSchema,
} from '../contracts/homepage.schemas.ts';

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
