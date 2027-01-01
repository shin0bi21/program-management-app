import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../http/authHooks.ts';
import { programCategoryReferenceDataSchema } from '../contracts/programCategoryReferenceData.schemas.ts';
import { programReferenceDataSchema } from '../contracts/programReferenceData.schemas.ts';
import { getEnabledProgramCategories, getProgramCategories } from '../services/programCategoryReferenceData.service.ts';
import { getProgramReferenceData } from '../services/programReferenceData.service.ts';

/** Registers the program and program category lookups. */
const programReferenceDataRoutes: FastifyPluginAsyncZod = async app => {
  // Assigned labels serve My Account; the service requires staff access only for unrestricted labels.
  app.get('/programs', {
    preValidation: [authenticate, app.limits.general],
    schema: programReferenceDataSchema,
  }, request => getProgramReferenceData(request.user, request.query));
  app.get('/program-categories', {
    preValidation: [authenticate, requireAccess('staff'), app.limits.general],
    schema: programCategoryReferenceDataSchema,
  }, request => {
    const { programId } = request.query;
    return programId ? getEnabledProgramCategories(request.user, programId) : getProgramCategories();
  });
};

export default programReferenceDataRoutes;
