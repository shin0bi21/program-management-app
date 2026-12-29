import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import cycleReferenceDataRoutes from '../cycles/routes/cycleReferenceData.routes.ts';
import programReferenceDataRoutes from '../programs/routes/programReferenceData.routes.ts';
import schoolReferenceDataRoutes from '../schools/routes/schoolReferenceData.routes.ts';
import staffReferenceDataRoutes from '../staff/routes/staffReferenceData.routes.ts';
import youthReferenceDataRoutes from '../youth/routes/youthReferenceData.routes.ts';

/**
 * Registers each resource's filter and selector lookups under `/api/reference-data`.
 * @example await app.register(referenceDataRoutes, { prefix: '/api/reference-data' });
 */
const referenceDataRoutes: FastifyPluginAsyncZod = async app => {
  app.register(cycleReferenceDataRoutes);
  app.register(programReferenceDataRoutes);
  app.register(schoolReferenceDataRoutes);
  app.register(staffReferenceDataRoutes);
  app.register(youthReferenceDataRoutes);
};

export default referenceDataRoutes;
