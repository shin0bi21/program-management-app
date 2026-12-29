import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../http/authHooks.ts';
import { youthReferenceDataSchema } from '../contracts/youthReferenceData.schemas.ts';
import { getYouthReferenceData } from '../services/youthReferenceData.service.ts';

/** Registers the youth lookup. */
const youthReferenceDataRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/youth', {
    preValidation: [authenticate, requirePermission('read:youth_profiles'), app.limits.general],
    schema: youthReferenceDataSchema,
  }, () => getYouthReferenceData());
};

export default youthReferenceDataRoutes;
