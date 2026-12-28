// Owner paths, backend-contract lookup, and live-reference stubs shared by frontend scaffold presets.
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { BACKEND_FEATURE_ROOT, featureStructureViolation, isCamelCase, isPascalCase } from '../../architecture/backend.ts';
import { FRONTEND_PAGES_ROOT } from '../../architecture/frontend.ts';
import { createWorkspace, toCamelCase, toPosix, type ScaffoldWorkspace } from '../shared/workspace.ts';

/** A backend contract file the new frontend code is typed from. */
export interface BackendContract {
  /** Singular camelCase domain, such as budget. */
  domain: string;
  /** Repository-relative path of the contract's common schemas file. */
  path: string;
}

export interface ScaffoldContext {
  workspace: ScaffoldWorkspace;
  frontendRoot: string;
  /** Resolves an owner folder, which must stay inside frontend/src. */
  owner: (ownerPath: string, label: string) => string;
  /** Checks a PascalCase name that ends with `suffix` and names something before it. */
  assertName: (name: string, label: string, suffix?: string) => void;
  /** Finds the existing backend contract for a page or owner path, or throws with the fix. */
  contract: (ownerOrPagePath: string, domainName: string, backendPath?: string) => BackendContract;
  /** Builds a stub module whose JSDoc points at a live reference file, which must still exist. */
  stub: (filePath: string, stub: Stub) => string;
}

export interface Stub {
  /** Default export name; names starting with `use` become hooks. */
  name: string;
  /** One-sentence JSDoc summary. */
  summary: string;
  /** Repository-relative live file to build this one like. */
  reference: string;
  contract?: BackendContract;
}

/**
 * Builds the frontend scaffold context. Exact folder placement is checked by `frontendStructureViolation` in `publishPlan`.
 * @example createContext().contract('Admin/Budgets', 'Budget')
 */
export function createContext(): ScaffoldContext {
  const workspace = createWorkspace();
  const { repoRoot } = workspace;
  const frontendRoot = join(repoRoot, 'frontend/src');
  const repoPath = (path: string) => toPosix(relative(repoRoot, path));

  return {
    workspace,
    frontendRoot,
    owner(ownerPath, label) {
      const owner = resolve(repoRoot, ownerPath);
      workspace.assertInside(owner, frontendRoot, label);
      return owner;
    },
    assertName(name, label, suffix = '') {
      if (!isPascalCase(name)) throw new Error(`${label} must use PascalCase.`);
      if (!name.endsWith(suffix)) throw new Error(`${label} must end with ${suffix}.`);
      if (suffix && name === suffix) throw new Error(`${label} must name a domain before ${suffix}.`);
    },
    contract(ownerOrPagePath, domainName, backendPath) {
      const fallback = toCamelCase(domainName);
      const featurePath = backendPath ?? backendFeaturePath(ownerOrPagePath);
      const layoutError = featureStructureViolation(`${BACKEND_FEATURE_ROOT}/${featurePath}/common/contracts/${fallback}.schemas.ts`);
      if (!isCamelCase(fallback) || layoutError) {
        throw new Error(`Backend feature path "${featurePath}" must be <feature> or <product-area>/<feature> in camelCase.`);
      }

      const contractsDir = join(repoRoot, BACKEND_FEATURE_ROOT, ...featurePath.split('/'), 'common/contracts');
      const domain = singleContractDomain(contractsDir) ?? fallback;
      const path = join(contractsDir, `${domain}.schemas.ts`);
      if (!existsSync(path)) {
        throw new Error(`No backend contract at ${repoPath(path)}. Create the backend feature first (npm run scaffold:backend -- feature ...) or pass --backend <feature-path>.`);
      }
      return { domain, path: repoPath(path) };
    },
    stub(filePath, { name, summary, reference, contract }) {
      if (!existsSync(join(repoRoot, reference))) {
        throw new Error(`Scaffold reference ${reference} no longer exists; point the preset at its new location.`);
      }

      const isHook = name.startsWith('use');
      const typedFrom = contract ? `, typed from ${contract.path}` : '';
      return workspace.sourceFile(filePath, `
        /**
         * ${summary}
         * Build it like the reference${typedFrom}.
         * @see ${reference}
         * @example ${isHook ? `const value = ${name}()` : `<${name} />`}
         */
        export default function ${name}() {
          throw new Error('${name} is not built yet.');
        }
      `);
    },
  };
}

/**
 * Guesses the backend feature path from a page path or page-owned folder; the contract lookup checks it exists.
 * @example backendFeaturePath('frontend/src/pages/Staff/Hours/components') // 'staff/hours'
 */
function backendFeaturePath(ownerOrPagePath: string): string {
  const normalized = toPosix(ownerOrPagePath);
  const pagePath = normalized.startsWith(`${FRONTEND_PAGES_ROOT}/`)
    ? normalized.slice(FRONTEND_PAGES_ROOT.length + 1)
    : normalized;
  const segments = pagePath.split('/');
  const components = segments.indexOf('components');
  return (components >= 0 ? segments.slice(0, components) : segments)
    .filter(segment => segment !== 'common')
    .map(toCamelCase)
    .join('/');
}

/**
 * Reads the domain stem of the only `*.schemas.ts` in a contracts folder.
 * @example singleContractDomain('/repo/backend/src/features/staff/tasks/common/contracts') // 'task'
 */
function singleContractDomain(contractsDir: string): string | undefined {
  if (!existsSync(contractsDir)) return undefined;
  const domains = readdirSync(contractsDir)
    .filter(name => name.endsWith('.schemas.ts'))
    .map(name => name.slice(0, -'.schemas.ts'.length));
  return domains.length === 1 ? domains[0] : undefined;
}
