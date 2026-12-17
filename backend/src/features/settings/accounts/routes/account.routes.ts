import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { revokeAccountInvite, setAccount, setAccountStatus } from '../services/accountService.ts';
import { getAccountTableData } from '../services/table/accountTableService.ts';
import { accountParamsSchema, accountQuerySchema, setAccountSchema, setAccountStatusSchema } from '../../../../contracts/settings/accounts/account.schemas.ts';

/**
 * Account listing, creates and full saves, active-status changes, and invitation revocation under `/api/accounts`.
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
  app.patch('/:id/status', { preValidation: write, schema: { ...accountParamsSchema, ...setAccountStatusSchema } }, request => (
    setAccountStatus(request.params.id, request.body.status, request.user)
  ));
  app.delete('/:id', { preValidation: write, schema: accountParamsSchema }, async request => {
    await revokeAccountInvite(request.params.id, request.user);
    return { message: 'Account invitation successfully revoked' };
  });
};

export default accountRoutes;
