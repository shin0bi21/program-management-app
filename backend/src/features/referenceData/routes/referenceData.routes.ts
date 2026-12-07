import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAnyPermission } from '../../../common/http/authHooks';
import { getCycleReferenceData } from '../services/cycleReferenceData';
import { getProgramReferenceData } from '../services/programReferenceData';
import { getSchoolReferenceData } from '../services/schoolReferenceData';
import { getStaffReferenceData } from '../services/staffReferenceData';
import { programReferenceDataSchema, staffReferenceDataSchema } from '../referenceData.schemas';

/**
 * Shared filter and selector lookups under `/api/reference-data`.
 * @example await app.register(referenceDataRoutes, { prefix: '/api/reference-data' });
 */
const referenceDataRoutes: FastifyPluginAsyncZod = async app => {
  const lookup = requireAnyPermission(
    'read:programs', 'write:programs', 'read:sessions', 'read:tasks', 'read:hours',
    'read:youth_profiles', 'read:outreach', 'read:accounts',
  );

  app.get('/cycles', { preValidation: [authenticate, lookup, app.limits.general] }, () => getCycleReferenceData());
  // Assigned labels serve My Account; the service checks capability only for unrestricted labels.
  app.get('/programs', { preValidation: [authenticate, app.limits.general], schema: programReferenceDataSchema }, request => (
    getProgramReferenceData(request.user, request.query.assignedOnly, request.query.includeInternal)
  ));
  app.get('/staff', {
    preValidation: [authenticate, requireAnyPermission('read:tasks', 'read:hours'), app.limits.general],
    schema: staffReferenceDataSchema,
  }, request => getStaffReferenceData(request.user, request.query.feature));
  app.get('/schools', {
    preValidation: [authenticate, requireAnyPermission('read:schools', 'write:schools', 'read:youth_profiles'), app.limits.general],
  }, () => getSchoolReferenceData());
};

export default referenceDataRoutes;
