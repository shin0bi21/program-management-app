import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../http/authHooks.ts';
import { schoolReferenceDataSchema } from '../contracts/schoolReferenceData.schemas.ts';
import { getSchoolReferenceData } from '../services/schoolReferenceData.service.ts';

/** Registers the school lookup. */
const schoolReferenceDataRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/schools', {
    preValidation: [authenticate, requireAccess('staff'), app.limits.general],
    schema: schoolReferenceDataSchema,
  }, () => getSchoolReferenceData());
};

export default schoolReferenceDataRoutes;
