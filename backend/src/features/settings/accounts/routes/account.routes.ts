import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { revokeAccountInvite, setAccount, toggleAccountStatus } from '../services/accountService.ts';
import { getAccountTableData } from '../services/table/accountTableService.ts';
import { accountParamsSchema, accountQuerySchema, setAccountSchema } from '../account.schemas.ts';
import { accountGuard } from '../policies/account.policies.ts';

/**
 * Account listing, creates and full saves, active-status toggles, and invitation revocation under `/api/accounts`.
 * @example await app.register(accountRoutes, { prefix: '/api/accounts' });
 */
const accountRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:accounts'), app.limits.general];
  const write = [authenticate, requirePermission('write:accounts'), app.limits.general];

  app.get('/', { preValidation: read, schema: accountQuerySchema }, request => getAccountTableData(request.user, request.query));
  app.post('/', { preValidation: write, schema: setAccountSchema }, async (request, reply) => (
    reply.code(201).send(await setAccount(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, schema: { ...accountParamsSchema, ...setAccountSchema } }, request => (
    setAccount(request.body, request.user, request.params.id)
  ));
  app.patch('/:id', { preValidation: write, preHandler: accountGuard, schema: accountParamsSchema }, request => (
    toggleAccountStatus(request.params.id, request.user)
  ));
  app.delete('/:id', { preValidation: write, preHandler: accountGuard, schema: accountParamsSchema }, async request => {
    await revokeAccountInvite(request.params.id, request.user);
    return { message: 'Account invitation successfully revoked' };
  });
};

export default accountRoutes;
