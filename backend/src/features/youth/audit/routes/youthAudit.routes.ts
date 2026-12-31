import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { youthAuditQuerySchema } from '../contracts/youthAudit.schemas.ts';
import { getYouthAuditData } from '../services/youthAudit.service.ts';

/** Registers the Youth audit read. */
const youthAuditRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/:id/audit', {
    preValidation: [authenticate, requirePermission('read:youth_profiles'), app.limits.general],
    schema: youthAuditQuerySchema,
  }, request => getYouthAuditData(request.params.id));
};

export default youthAuditRoutes;
