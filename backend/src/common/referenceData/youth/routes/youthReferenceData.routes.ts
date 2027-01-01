import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../http/authHooks.ts';
import { youthReferenceDataSchema } from '../contracts/youthReferenceData.schemas.ts';
import { getYouthReferenceData } from '../services/youthReferenceData.service.ts';

/** Registers the youth lookup. */
const youthReferenceDataRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/youth', {
    preValidation: [authenticate, requireAccess('staff'), app.limits.general],
    schema: youthReferenceDataSchema,
  }, () => getYouthReferenceData());
};

export default youthReferenceDataRoutes;
