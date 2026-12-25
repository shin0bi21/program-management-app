import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { sendStoredFile } from '../../../../common/http/fileReply.ts';
import {
  getHomepageImageFile,
  getPublicHomepageImages,
  getPublicHomepagePrograms,
  getPublicHomepageTeam,
  submitPublicLead,
} from '../services/homepage.service.ts';
import {
  homepageImageFileParamsSchema,
  homepageImageParamsSchema,
  homepageImagesSchema,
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
const publicHomepageRoutes: FastifyPluginAsyncZod = async app => {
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

export default publicHomepageRoutes;
