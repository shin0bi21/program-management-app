// Plans a backend feature's `common/` layers and optional capabilities without editing existing files.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  BACKEND_FEATURE_ROOT,
  DELETE_STATUS_CODE,
  featureStructureViolation,
  isCamelCase,
} from '../../architecture/backend.ts';
import {
  createEmptyPlan,
  toKebabCase,
  toPascalCase,
  type ScaffoldPlan,
  type ScaffoldWorkspace,
} from '../shared/workspace.ts';
import { addCapabilityFiles } from './capabilities.ts';

export interface BackendFeatureSpec {
  featurePath: string;
  domain: string;
  Domain: string;
  resource: string;
  featureDir: string;
  backendSrcRoot: string;
}

/**
 * Validates the backend feature path and singular camelCase domain name through `featureStructureViolation`.
 * @example resolveFeatureSpec(workspace, 'admin/budgets', 'budget')
 */
export function resolveFeatureSpec(
  workspace: ScaffoldWorkspace,
  featurePath: string,
  domain: string,
): BackendFeatureSpec {
  if (!isCamelCase(domain)) {
    throw new Error('Domain name must use singular camelCase, such as budget.');
  }
  const probePath = `${BACKEND_FEATURE_ROOT}/${featurePath}/common/contracts/${domain}.schemas.ts`;
  const violation = featureStructureViolation(probePath);
  if (violation) {
    throw new Error(`Invalid backend feature path "${featurePath}": ${violation}`);
  }

  const parts = featurePath.split('/');
  const backendSrcRoot = join(workspace.repoRoot, 'backend/src');
  return {
    featurePath,
    domain,
    Domain: toPascalCase(domain),
    resource: toKebabCase(parts.at(-1)!),
    featureDir: join(workspace.repoRoot, BACKEND_FEATURE_ROOT, ...parts),
    backendSrcRoot,
  };
}

/**
 * Deduplicates capability names and rejects `common` or non-camelCase values.
 * @example validateCapabilities(['table', 'calendar'])
 */
export function validateCapabilities(capabilities: string[]): string[] {
  const unique = [...new Set(capabilities)];
  for (const capability of unique) {
    if (capability === 'common' || !isCamelCase(capability)) {
      throw new Error(`Capability "${capability}" must be a camelCase name other than common.`);
    }
  }
  return unique;
}

/**
 * Returns a repository-relative live reference path for a stub's JSDoc, failing when the file has moved.
 * @example liveReference(workspace, 'backend/src/features/staff/tasks/common/services/task.service.ts')
 */
export function liveReference(workspace: ScaffoldWorkspace, path: string): string {
  if (!existsSync(join(workspace.repoRoot, path))) {
    throw new Error(`Scaffold reference ${path} no longer exists; point the preset at its new location.`);
  }
  return path;
}

/**
 * Plans a new backend feature (`common/` plus optional capabilities).
 * @example planBackendFeature(workspace, 'admin/budgets', 'budget', ['table'])
 */
export function planBackendFeature(
  workspace: ScaffoldWorkspace,
  featurePath: string,
  domain: string,
  capabilities: string[],
): ScaffoldPlan {
  const spec = resolveFeatureSpec(workspace, featurePath, domain);
  const uniqueCapabilities = validateCapabilities(capabilities);
  const plan = createEmptyPlan();

  addCommonFiles(workspace, spec, uniqueCapabilities, plan);
  for (const capability of uniqueCapabilities) {
    addCapabilityFiles(workspace, spec, capability, plan);
  }

  return plan;
}

/** Populates `common/{contracts,policies,routes}` and a service stub that points at the Tasks service. */
function addCommonFiles(
  workspace: ScaffoldWorkspace,
  spec: BackendFeatureSpec,
  capabilities: string[],
  plan: ScaffoldPlan,
): void {
  const { domain, Domain, resource, featureDir, backendSrcRoot } = spec;
  const commonDir = join(featureDir, 'common');
  const contractsDir = join(commonDir, 'contracts');
  const policiesDir = join(commonDir, 'policies');
  const servicesDir = join(commonDir, 'services');
  const routesDir = join(commonDir, 'routes');

  const schemasPath = join(contractsDir, `${domain}.schemas.ts`);
  const policiesPath = join(policiesDir, `${domain}.policies.ts`);
  const servicePath = join(servicesDir, `${domain}.service.ts`);
  const routesPath = join(routesDir, `${domain}.routes.ts`);

  const contractReference = liveReference(workspace, 'backend/src/features/staff/tasks/common/contracts/task.schemas.ts');
  plan.set(schemasPath, workspace.sourceFile(schemasPath, `
    // Starting ${Domain} contract: replace the placeholder fields, building it like ${contractReference}.
    import { z } from 'zod';

    export const ${domain}Schema = z.object({
      id: z.string(),
      title: z.string(),
      writable: z.boolean(),
    });

    export const ${domain}ParamsSchema = {
      params: z.object({ id: z.string().uuid('Invalid ${domain} ID') }),
    };

    export const ${domain}FiltersSchema = z.object({
      search: z.string().trim().max(120).optional().default(''),
    });

    const ${domain}Fields = z.object({
      title: z.string().trim().min(1, 'Title is required').max(255, 'Title cannot exceed 255 characters'),
    });

    export const set${Domain}Schema = {
      body: ${domain}Fields,
      patchBody: ${domain}Fields.partial().refine(
        input => Object.keys(input).length > 0,
        { message: 'Include at least one change in the edit request.' },
      ),
      response: { 200: ${domain}Schema, 201: ${domain}Schema },
    };

    export type ${Domain} = z.infer<typeof ${domain}Schema>;
    export type ${Domain}Filters = z.infer<typeof ${domain}FiltersSchema>;
    export type Set${Domain}Input = z.infer<typeof set${Domain}Schema.body>;
  `));

  const errorsFromPolicies = workspace.relativeImport(policiesDir, join(backendSrcRoot, 'common/errors'), '.ts');
  const authTypesFromPolicies = workspace.relativeImport(policiesDir, join(backendSrcRoot, 'common/types/auth'), '.ts');
  plan.set(policiesPath, workspace.sourceFile(policiesPath, `
    import { ForbiddenError } from '${errorsFromPolicies}';
    import type { AccessTokenPayload } from '${authTypesFromPolicies}';

    export type ${Domain}Permission = 'read:${resource}' | 'write:${resource}';

    /**
     * Verifies that the signed-in user holds write access for ${resource}.
     * @example assert${Domain}WriteAccess(request.user)
     */
    export function assert${Domain}WriteAccess(user: AccessTokenPayload): void {
      if (!user.permissions.includes('write:${resource}')) {
        throw new ForbiddenError('Insufficient permissions to modify ${resource}');
      }
    }
  `));

  const authTypesFromServices = workspace.relativeImport(servicesDir, join(backendSrcRoot, 'common/types/auth'), '.ts');
  const serviceReference = liveReference(workspace, 'backend/src/features/staff/tasks/common/services/task.service.ts');
  plan.set(servicePath, workspace.sourceFile(servicePath, `
    import type { AccessTokenPayload } from '${authTypesFromServices}';
    import type { ${Domain}, Set${Domain}Input } from '../contracts/${domain}.schemas.ts';

    /**
     * Creates or updates a ${Domain} inside an audited transaction.
     * Build it like ${serviceReference}, starting from \`npm run scaffold:backend -- mutation save <table>\`.
     * @example await set${Domain}({ title: 'FY27' }, user)
     */
    export async function set${Domain}(
      _input: Set${Domain}Input | Partial<Set${Domain}Input>,
      _user: AccessTokenPayload,
      _id?: ${Domain}['id'],
    ): Promise<${Domain}> {
      throw new Error('set${Domain} is not built yet.');
    }

    /**
     * Deletes a ${Domain} inside an audited transaction.
     * Build it like ${serviceReference}, starting from \`npm run scaffold:backend -- mutation delete <table>\`.
     * @example await delete${Domain}('record-1', user)
     */
    export async function delete${Domain}(_id: ${Domain}['id'], _user: AccessTokenPayload): Promise<void> {
      throw new Error('delete${Domain} is not built yet.');
    }
  `));

  const authHooksFromRoutes = workspace.relativeImport(routesDir, join(backendSrcRoot, 'common/http/authHooks'), '.ts');
  const capabilityImports = capabilities
    .map(cap => {
      const capPlugin = `${domain}${toPascalCase(cap)}Routes`;
      const capFile = `${domain}${toPascalCase(cap)}.routes.ts`;
      return `import ${capPlugin} from '../../${cap}/routes/${capFile}';`;
    })
    .join('\n');
  const capabilityRegistrations = capabilities
    .map(cap => `app.register(${domain}${toPascalCase(cap)}Routes);`)
    .join('\n');

  plan.set(routesPath, workspace.sourceFile(routesPath, `
    import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
    import { authenticate, requirePermission } from '${authHooksFromRoutes}';
    ${capabilityImports}
    import { ${domain}ParamsSchema, set${Domain}Schema } from '../contracts/${domain}.schemas.ts';
    import { delete${Domain}, set${Domain} } from '../services/${domain}.service.ts';

    /**
     * Registers ${Domain} routes and capability plugins; add ${Domain}Permission to common/types/auth.ts.
     * @example await app.register(${domain}Routes, { prefix: '/api/${resource}' });
     */
    const ${domain}Routes: FastifyPluginAsyncZod = async app => {
      const write = [authenticate, requirePermission('write:${resource}'), app.limits.general];

      ${capabilityRegistrations}

      app.post('/', { preValidation: write, schema: set${Domain}Schema }, async (request, reply) => (
        reply.code(201).send(await set${Domain}(request.body, request.user))
      ));
      app.patch('/:id', {
        preValidation: write,
        schema: {
          ...${domain}ParamsSchema,
          body: set${Domain}Schema.patchBody,
          response: { 200: set${Domain}Schema.response[200] },
        },
      }, request => set${Domain}(request.body, request.user, request.params.id));
      app.delete('/:id', { preValidation: write, schema: ${domain}ParamsSchema }, async (request, reply) => {
        await delete${Domain}(request.params.id, request.user);
        return reply.code(${DELETE_STATUS_CODE}).send();
      });
    };

    export default ${domain}Routes;
  `));

}
