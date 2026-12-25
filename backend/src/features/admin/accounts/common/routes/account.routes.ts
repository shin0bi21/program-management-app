import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { readUpload } from '../../../../../common/http/fileUpload.ts';
import { revokeAccountInvite, setAccount, setAccountStatus } from '../services/account.service.ts';
import { deleteUserPhoto, getUserPhoto, setUserPhoto } from '../services/accountPhoto.service.ts';
import { getAccountTableData } from '../../table/services/accountTable.service.ts';
import {
  ACCOUNT_ROLE_OPTIONS,
  ACCOUNT_STATUS_OPTIONS,
  accountParamsSchema,
  accountPhotoSchema,
  accountQuerySchema,
  accountReferenceDataSchema,
  setAccountSchema,
  setAccountStatusSchema,
} from '../contracts/account.schemas.ts';

/**
 * Account listing, creates and full saves, active-status changes, and invitation revocation under `/api/accounts`.
 * @example await app.register(accountRoutes, { prefix: '/api/accounts' });
 */
const accountRoutes: FastifyPluginAsyncZod = async app => {
  const self = [authenticate, app.limits.general];
  const read = [authenticate, requirePermission('read:accounts'), app.limits.general];
  const write = [authenticate, requirePermission('write:accounts'), app.limits.general];

  app.get('/reference-data', { preValidation: self, schema: accountReferenceDataSchema }, () => ({
    roles: ACCOUNT_ROLE_OPTIONS,
    statuses: ACCOUNT_STATUS_OPTIONS,
  }));
  app.get('/me/photo', { preValidation: self, schema: accountPhotoSchema }, request => (
    getUserPhoto(request.user.userId)
  ));
  app.put('/me/photo', { preValidation: self, schema: accountPhotoSchema }, async request => {
    const { file } = await readUpload(request, z.object({}));
    return setUserPhoto(request.user.userId, file);
  });
  app.delete('/me/photo', { preValidation: self }, async (request, reply) => {
    await deleteUserPhoto(request.user.userId);
    return reply.code(204).send();
  });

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
  app.delete('/:id', { preValidation: write, schema: accountParamsSchema }, async (request, reply) => {
    await revokeAccountInvite(request.params.id, request.user);
    return reply.code(204).send();
  });
};

export default accountRoutes;
