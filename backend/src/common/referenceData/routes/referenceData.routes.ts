import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAnyPermission, requirePermission } from '../../http/authHooks.ts';
import { getCycleReferenceData } from '../services/cycleReferenceData.service.ts';
import { getProgramCategories } from '../services/programCategoryReferenceData.service.ts';
import { getProgramReferenceData } from '../services/programReferenceData.service.ts';
import { getSchoolReferenceData } from '../services/schoolReferenceData.service.ts';
import { getStaffReferenceData } from '../services/staffReferenceData.service.ts';
import { getYouthReferenceData } from '../services/youthReferenceData.service.ts';
import {
  cycleReferenceDataSchema,
  programCategoryReferenceDataSchema,
  programReferenceDataSchema,
  schoolReferenceDataSchema,
  staffReferenceDataSchema,
  youthReferenceDataSchema,
} from '../contracts/referenceData.schemas.ts';

/**
 * Shared filter and selector lookups under `/api/reference-data`.
 * @example await app.register(referenceDataRoutes, { prefix: '/api/reference-data' });
 */
const referenceDataRoutes: FastifyPluginAsyncZod = async app => {
  const lookup = requireAnyPermission(
    'read:programs', 'write:programs', 'read:sessions', 'read:tasks', 'read:hours',
    'read:youth_profiles', 'read:outreach', 'read:accounts',
  );

  app.get('/cycles', { preValidation: [authenticate, lookup, app.limits.general], schema: cycleReferenceDataSchema }, () => getCycleReferenceData());
  app.get('/program-categories', { preValidation: [authenticate, lookup, app.limits.general], schema: programCategoryReferenceDataSchema }, request => getProgramCategories(request.query.programId));
  // Assigned labels serve My Account; the service checks capability only for unrestricted labels.
  app.get('/programs', { preValidation: [authenticate, app.limits.general], schema: programReferenceDataSchema }, request => (
    getProgramReferenceData(request.user, request.query)
  ));
  app.get('/staff', {
    preValidation: [authenticate, requireAnyPermission('read:tasks', 'read:hours'), app.limits.general],
    schema: staffReferenceDataSchema,
  }, request => getStaffReferenceData(request.user, request.query.feature));
  app.get('/schools', {
    preValidation: [authenticate, requireAnyPermission('read:schools', 'write:schools', 'read:youth_profiles'), app.limits.general],
    schema: schoolReferenceDataSchema,
  }, () => getSchoolReferenceData());
  app.get('/youth', {
    preValidation: [authenticate, requirePermission('read:youth_profiles'), app.limits.general],
    schema: youthReferenceDataSchema,
  }, () => getYouthReferenceData());
};

export default referenceDataRoutes;
