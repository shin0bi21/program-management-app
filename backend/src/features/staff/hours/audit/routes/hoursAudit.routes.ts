import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { auditQuerySchema } from '../../../../../common/contracts/audit.schemas.ts';
import { authenticate, requireAccess } from '../../../../../common/http/authHooks.ts';
import { getHoursAuditData } from '../services/hoursAudit.service.ts';

/** Registers the Hours audit read. */
const hoursAuditRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/:id/audit', {
    preValidation: [authenticate, requireAccess('admin'), app.limits.general],
    schema: auditQuerySchema,
  }, request => getHoursAuditData(request.params.id));
};

export default hoursAuditRoutes;
