import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate } from '../../../../common/http/authHooks.ts';
import { getPreference, setPreference } from '../services/preferenceService.ts';
import { getPreferenceSchema, setPreferenceSchema } from '../../../../contracts/settings/preferences/preference.schemas.ts';

/**
 * The signed-in user's own saved preferences under `/api/preferences`; no capability is required.
 * @example await app.register(preferenceRoutes, { prefix: '/api/preferences' });
 */
const preferenceRoutes: FastifyPluginAsyncZod = async app => {
  const own = [authenticate, app.limits.general];

  app.get('/:preferenceKey', { preValidation: own, schema: getPreferenceSchema }, request => (
    getPreference(request.user.userId, request.params.preferenceKey)
  ));
  app.put('/:preferenceKey', { preValidation: own, schema: setPreferenceSchema }, request => (
    setPreference(request.user.userId, request.params.preferenceKey, request.body)
  ));
};

export default preferenceRoutes;
