import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { programCycleGuard } from '../../../../../common/policies/program.policies.ts';
import { programRosterSchema, setProgramRosterSchema } from '../contracts/programRoster.schemas.ts';
import { getProgramRosterYouth, setProgramRoster } from '../services/programRoster.service.ts';

/** Registers program roster read and write routes inside the Programs plugin. */
const programRosterRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/:programId/cycles/:cycleId/roster', {
    preValidation: [authenticate, requirePermission('read:programs', 'read:youth_profiles'), app.limits.general],
    preHandler: programCycleGuard,
    schema: programRosterSchema,
  }, request => getProgramRosterYouth(request.params.programId, request.params.cycleId));
  app.put('/:programId/cycles/:cycleId/roster', {
    preValidation: [authenticate, requirePermission('write:enrollments'), app.limits.general],
    preHandler: programCycleGuard,
    schema: setProgramRosterSchema,
  }, request => setProgramRoster(request.params.programId, request.params.cycleId, request.body, request.user));
};

export default programRosterRoutes;
