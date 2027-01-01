import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../http/authHooks.ts';
import { staffReferenceDataSchema } from '../contracts/staffReferenceData.schemas.ts';
import { getStaffReferenceData } from '../services/staffReferenceData.service.ts';

/** Registers the staff lookup. */
const staffReferenceDataRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/staff', {
    preValidation: [authenticate, requireAccess('staff'), app.limits.general],
    schema: staffReferenceDataSchema,
  }, request => getStaffReferenceData(request.user, request.query.feature));
};

export default staffReferenceDataRoutes;
