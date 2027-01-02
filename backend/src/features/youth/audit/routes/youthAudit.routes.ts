import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { auditQuerySchema } from '../../../../common/contracts/audit.schemas.ts';
import { authenticate, requireAccess } from '../../../../common/http/authHooks.ts';
import { getYouthAuditData } from '../services/youthAudit.service.ts';

/** Registers the Youth audit read. */
const youthAuditRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/:id/audit', {
    preValidation: [authenticate, requireAccess('admin'), app.limits.general],
    schema: auditQuerySchema,
  }, request => getYouthAuditData(request.params.id));
};

export default youthAuditRoutes;
