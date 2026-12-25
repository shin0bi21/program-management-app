// Build the path and source-formatting context shared by frontend presets.
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { Project, QuoteKind } from 'ts-morph';
import { isDashboardOwner, isDirectPageComponentsOwner, isFeatureModalOwner, isPageModalOwner, isPascalCase } from './structure.ts';

const FORMAT_SETTINGS = {
  convertTabsToSpaces: true,
  ensureNewLineAtEndOfFile: true,
  indentSize: 2,
};

export interface ScaffoldPlan {
  files: Map<string, string>;
}

export interface ScaffoldContext {
  repoRoot: string;
  frontendRoot: string;
  assertInside: (path: string, boundary: string, label: string) => void;
  assertPascalCase: (name: string, label: string) => void;
  componentOwner: (owner: string, name: string, suffix: string, label: string) => string;
  dashboardOwner: (ownerPath: string) => string;
  modalOwner: (ownerPath: string) => string;
  pageComponentsOwner: (ownerPath: string, label: string) => string;
  relativeImport: (fromDirectory: string, target: string) => string;
  sourceFile: (path: string, text: string) => string;
}

/**
 * Builds guarded frontend destinations and in-memory formatting helpers for the configured repository root.
 * @example createContext().relativeImport('/repo/a', '/repo/b') // '../b'
 */
export function createContext(): ScaffoldContext {
  // 1. Resolve repository and frontend boundaries for every planned destination.
  const repoRoot = resolve(process.env.SCAFFOLD_REPO_ROOT ?? resolve(import.meta.dirname, '../../..'));
  const frontendRoot = join(repoRoot, 'frontend/src');
  const project = new Project({
    manipulationSettings: { quoteKind: QuoteKind.Single },
    skipAddingFilesFromTsConfig: true,
    useInMemoryFileSystem: true,
  });

  // 2. Define shared path and naming guards before resolving owners.
  /**
   * Rejects a resolved destination outside its boundary; label identifies the invalid request in errors.
   * @example assertInside('/repo/frontend/src/Page.tsx', '/repo/frontend/src', 'Page') // returns normally
   */
  const assertInside = (path: string, boundary: string, label: string): void => {
    const pathFromBoundary = relative(boundary, path);
    if (pathFromBoundary === '..' || pathFromBoundary.startsWith(`..${sep}`) || isAbsolute(pathFromBoundary)) {
      throw new Error(`${label} must stay inside ${toPosix(relative(repoRoot, boundary))}.`);
    }
  };

  /**
   * Rejects a name that is not PascalCase, using label to identify its role.
   * @example assertPascalCase('HourTable', 'Table name') // returns normally
   */
  const assertPascalCase = (name: string, label: string): void => {
    if (!isPascalCase(name)) throw new Error(`${label} must use PascalCase.`);
  };

  /**
   * Resolves a repository-relative owner and rejects paths outside frontend source.
   * @example resolveOwner('frontend/src/pages', 'Page owner') // absolute frontend pages path
   */
  const resolveOwner = (ownerPath: string, label: string): string => {
    const owner = resolve(repoRoot, ownerPath);
    assertInside(owner, frontendRoot, label);
    return owner;
  };

  // 3. Validate preset-specific owners against the supported page and feature layouts.
  /**
   * Resolves a root or route-family page components owner, rejecting other directory layouts.
   * @example pageComponentsOwner('frontend/src/pages/Staff/Hours/components', 'Table') // absolute owner path
   */
  const pageComponentsOwner = (ownerPath: string, label: string): string => {
    const owner = resolveOwner(ownerPath, `${label} owner`);
    const parts = toPosix(relative(repoRoot, owner)).split('/');
    if (!isDirectPageComponentsOwner(parts)) {
      throw new Error(`${label} owner must be a root or route-family page components directory.`);
    }
    return owner;
  };

  /**
   * Resolves a page components or domain dashboard directory for a dashboard.
   * @example dashboardOwner('frontend/src/pages/Programming/Sessions/components/SessionDashboard') // absolute owner path
   */
  const dashboardOwner = (ownerPath: string): string => {
    const owner = resolveOwner(ownerPath, 'Dashboard owner');
    const parts = toPosix(relative(repoRoot, owner)).split('/');
    if (!isDashboardOwner(parts)) {
      throw new Error('Dashboard owner must be a page components directory or a PascalCase dashboard directory beneath it.');
    }
    return owner;
  };

  /**
   * Resolves a supported page or shared-feature modal owner; unsupported layouts throw.
   * @example modalOwner('frontend/src/common/features') // absolute common-features path
   */
  const modalOwner = (ownerPath: string): string => {
    const owner = resolveOwner(ownerPath, 'Modal owner');
    const parts = toPosix(relative(repoRoot, owner)).split('/');
    if (!isPageModalOwner(parts) && !isFeatureModalOwner(parts)) {
      throw new Error('Modal owner must be inside a page, page-family common, the common-features root, or a common-feature components owner.');
    }
    return owner;
  };

  // 4. Supply guarded paths, relative imports, and in-memory source formatting.
  return {
    repoRoot,
    frontendRoot,
    assertInside,
    assertPascalCase,
    /**
     * Validates a PascalCase domain name and required suffix, then returns its directory under owner.
     * @example context.componentOwner('/repo/components', 'HourTable', 'Table', 'Table') // '/repo/components/HourTable'
     */
    componentOwner(owner, name, suffix, label) {
      // 1. Require a domain name with the preset suffix before choosing its directory.
      assertPascalCase(name, `${label} name`);
      if (!name.endsWith(suffix)) throw new Error(`${label} name must end with ${suffix}.`);
      if (name === suffix) {
        throw new Error(`${label} name must include a domain name before ${suffix}.`);
      }
      // 2. Place the component directly under the validated owner.
      return join(owner, name);
    },
    dashboardOwner,
    modalOwner,
    pageComponentsOwner,
    /**
     * Returns a relative module path with forward slashes and an explicit relative prefix.
     * @example context.relativeImport('/repo/a', '/repo/a/Modal') // './Modal'
     */
    relativeImport(fromDirectory, target) {
      const path = toPosix(relative(fromDirectory, target));
      return path.startsWith('.') ? path : `./${path}`;
    },
    /**
     * Formats supplied TypeScript source in memory; path labels the source without creating a disk file.
     * @example context.sourceFile('/repo/example.ts', 'export const count=1;') // formatted source text
     */
    sourceFile(path, text) {
      const file = project.createSourceFile(toPosix(path), text, { overwrite: true });
      file.formatText(FORMAT_SETTINGS);
      return file.getFullText();
    },
  };
}

/**
 * Converts platform path separators to forward slashes for imports and CLI output.
 * @example toPosix('frontend/src') // 'frontend/src'
 */
export function toPosix(path: string): string {
  return path.split(sep).join('/');
}
