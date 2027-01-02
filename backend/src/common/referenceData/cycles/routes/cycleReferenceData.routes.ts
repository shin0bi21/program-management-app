import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate } from '../../../http/authHooks.ts';
import { cycleReferenceDataSchema } from '../contracts/cycleReferenceData.schemas.ts';
import { getCycleReferenceData } from '../services/cycleReferenceData.service.ts';

/** Registers the cycle lookup. Cycles are dates for filtering data, so any signed-in user can read them. */
const cycleReferenceDataRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/cycles', {
    preValidation: [authenticate, app.limits.general],
    schema: cycleReferenceDataSchema,
  }, () => getCycleReferenceData());
};

export default cycleReferenceDataRoutes;
