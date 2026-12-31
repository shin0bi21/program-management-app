// Plans a backend feature's `common/` layers and optional capabilities without editing existing files.
import { join } from 'node:path';
import {
  BACKEND_FEATURE_ROOT,
  featureStructureViolation,
  isCamelCase,
} from '../../architecture/backend.ts';
import {
  createEmptyPlan,
  liveReference,
  testOutline,
  toKebabCase,
  toPascalCase,
  type ScaffoldPlan,
  type ScaffoldWorkspace,
} from '../shared/workspace.ts';
import { addCapabilityFiles } from './capabilities.ts';

/** Each shared layer's test file, named as in Tasks, with the sections its guide lists. */
const COMMON_TESTS = [
  { file: 'contracts/task.schemas.test.ts', subject: 'contract', sections: ['Accepted values', 'Rejected values', 'Cleaned-up values'] },
  { file: 'services/task.service.test.ts', subject: 'service', sections: ['Row query and list', 'Save', 'Single-part change', 'Delete'] },
  { file: 'routes/task.routes.test.ts', subject: 'routes', sections: ['Permission', 'Validation', 'Guard', 'Response'] },
] as const;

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

/** Populates `common/` with contract, policy, service, and route stubs and test outlines; the route stub registers the capabilities. */
function addCommonFiles(
  workspace: ScaffoldWorkspace,
  spec: BackendFeatureSpec,
  capabilities: string[],
  plan: ScaffoldPlan,
): void {
  const { domain, Domain, resource, featureDir } = spec;
  const commonDir = join(featureDir, 'common');
  const referenceDir = 'backend/src/features/staff/tasks/common';

  for (const [folder, suffix] of [['contracts', 'schemas'], ['policies', 'policies'], ['services', 'service']]) {
    const filename = `${domain}.${suffix}.ts`;
    const path = join(commonDir, folder!, filename);
    plan.set(path, workspace.sourceFile(path, `
      // Build it like ${liveReference(workspace, `${referenceDir}/${folder}/task.${suffix}.ts`)}.
      throw new Error('${filename} is not built yet.');
    `));
  }

  const routesPath = join(commonDir, 'routes', `${domain}.routes.ts`);
  const capabilityImports = capabilities
    .map(capability => {
      const stem = `${domain}${toPascalCase(capability)}`;
      return `import ${stem}Routes from '../../${capability}/routes/${stem}.routes.ts';\n`;
    })
    .join('');
  const capabilityRegistrations = capabilities
    .map(capability => `app.register(${domain}${toPascalCase(capability)}Routes);\n`)
    .join('');

  plan.set(routesPath, workspace.sourceFile(routesPath, `
    import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
    ${capabilityImports}
    /**
     * Registers ${Domain} routes and capability plugins.
     * Build it like ${liveReference(workspace, `${referenceDir}/routes/task.routes.ts`)}.
     * @example await app.register(${domain}Routes, { prefix: '/api/${resource}' });
     */
    const ${domain}Routes: FastifyPluginAsyncZod = async ${capabilities.length > 0 ? 'app' : '()'} => {
      ${capabilityRegistrations}
      throw new Error('${domain}Routes is not built yet.');
    };

    export default ${domain}Routes;
  `));

  for (const { file, subject, sections } of COMMON_TESTS) {
    const path = join(commonDir, file.replace('task', domain));
    plan.set(path, testOutline(workspace, path, `${Domain} ${subject}`, sections, `${referenceDir}/${file}`));
  }
}
