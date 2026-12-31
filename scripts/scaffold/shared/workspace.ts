// Shared ts-morph AST workspace, formatting, syntax checking, and exclusive publication for scaffolds.
import { existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { Project, QuoteKind, type SourceFile } from 'ts-morph';

const FORMAT_SETTINGS = {
  convertTabsToSpaces: true,
  ensureNewLineAtEndOfFile: true,
  indentSize: 2,
};

export class CliUsageError extends Error {}

export type ScaffoldPlan = Map<string, string>;

export interface ScaffoldWorkspace {
  repoRoot: string;
  project: Project;
  assertInside: (targetPath: string, boundary: string, label: string) => void;
  relativeImport: (fromDirectory: string, target: string, extension?: string) => string;
  sourceFile: (filePath: string, text: string) => string;
}

/**
 * Creates a repository-bounded ts-morph workspace for building and formatting new scaffold files in memory.
 * @example createWorkspace().relativeImport('/repo/a', '/repo/b') // '../b'
 */
export function createWorkspace(): ScaffoldWorkspace {
  const repoRoot = resolve(import.meta.dirname, '../../..');
  const project = new Project({
    manipulationSettings: { quoteKind: QuoteKind.Single },
    skipAddingFilesFromTsConfig: true,
    useInMemoryFileSystem: true,
  });

  const assertInside = (targetPath: string, boundary: string, label: string): void => {
    const pathFromBoundary = relative(boundary, targetPath);
    if (pathFromBoundary === '..' || pathFromBoundary.startsWith(`..${sep}`) || isAbsolute(pathFromBoundary)) {
      throw new Error(`${label} must stay inside ${toPosix(relative(repoRoot, boundary) || '.')}.`);
    }
  };

  const formatAndValidate = (file: SourceFile, filePath: string): string => {
    file.formatText(FORMAT_SETTINGS);
    const parseDiagnostics = (file.compilerNode as unknown as { parseDiagnostics?: Array<{ messageText: unknown }> }).parseDiagnostics ?? [];
    if (parseDiagnostics.length > 0) {
      throw new Error(`Invalid TypeScript syntax generated for ${toPosix(relative(repoRoot, filePath))}.`);
    }
    return file.getFullText();
  };

  return {
    repoRoot,
    project,
    assertInside,
    relativeImport(fromDirectory, target, extension = '') {
      const rel = toPosix(relative(fromDirectory, `${target}${extension}`));
      return rel.startsWith('.') ? rel : `./${rel}`;
    },
    sourceFile(filePath, text) {
      const file = project.createSourceFile(toPosix(filePath), text.trimStart(), { overwrite: true });
      return formatAndValidate(file, filePath);
    },
  };
}

/** Creates an empty new-file scaffold plan. @example createEmptyPlan() */
export function createEmptyPlan(): ScaffoldPlan {
  return new Map();
}

/**
 * Validates boundaries, shared architecture placement, and overwrite conflicts, then previews (`dryRun`) or creates planned files.
 * @example publishPlan(workspace, frontendRoot, plan, true, frontendStructureViolation)
 */
export function publishPlan(
  workspace: ScaffoldWorkspace,
  createBoundary: string,
  plan: ScaffoldPlan,
  dryRun: boolean,
  validatePath: (repoRelativePath: string) => string | undefined = () => undefined,
): string[] {
  const plannedPaths: string[] = [];
  plan.forEach((_contents, targetPath) => {
    workspace.assertInside(targetPath, createBoundary, 'Scaffold destination');
    const relPath = toPosix(relative(workspace.repoRoot, targetPath));
    if (/\.(?:ts|tsx)$/.test(relPath)) {
      const violation = validatePath(relPath);
      if (violation) throw new Error(`${relPath}: ${violation}`);
    }
    plannedPaths.push(relPath);
  });

  const conflicts = [...plan.keys()].filter(pathExists);
  if (conflicts.length > 0) {
    throw new Error(`Refusing to overwrite existing files:\n${conflicts.map(toPosix).join('\n')}`);
  }

  if (dryRun) return plannedPaths;

  plan.forEach((contents, targetPath) => {
    mkdirSync(dirname(targetPath), { recursive: true });
    writeFileSync(targetPath, contents, { flag: 'wx' });
  });
  return plannedPaths;
}

/**
 * Returns a repository-relative live file for a stub to be built like, failing when the file has moved.
 * @example liveReference(workspace, 'backend/src/features/staff/tasks/common/services/task.service.ts')
 */
export function liveReference(workspace: ScaffoldWorkspace, path: string): string {
  if (!existsSync(join(workspace.repoRoot, path))) {
    throw new Error(`Scaffold reference ${path} no longer exists; point the preset at its new location.`);
  }
  return path;
}

/**
 * Builds an unfinished test file: setup, one comment per section of the layer's guide, then helpers.
 * @example testOutline(workspace, '/repo/budget.service.test.ts', 'Budget service', ['Save', 'Delete'], reference)
 */
export function testOutline(
  workspace: ScaffoldWorkspace,
  filePath: string,
  subject: string,
  sections: readonly string[],
  reference: string,
): string {
  return workspace.sourceFile(filePath, `
    import { describe } from 'vitest';

    // Build it like ${liveReference(workspace, reference)}.
    // Put shared data, mocks, and setup here.

    describe('${subject}', () => {
      ${sections.map(section => `// ${section}.`).join('\n\n')}

      throw new Error('${basename(filePath)} is not built yet.');
    });

    // Put helper functions here.
  `);
}

/** Converts platform path separators to forward slashes. @example toPosix('a\\b') // 'a/b' */
export function toPosix(targetPath: string): string {
  return targetPath.split(sep).join('/');
}

/** Converts PascalCase or camelCase to lowerCamelCase. @example toCamelCase('BudgetOverview') // 'budgetOverview' */
export function toCamelCase(value: string): string {
  return `${value.charAt(0).toLowerCase()}${value.slice(1)}`;
}

/** Converts camelCase or PascalCase to PascalCase. @example toPascalCase('budget') // 'Budget' */
export function toPascalCase(value: string): string {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

/** Converts camelCase or PascalCase to kebab-case. @example toKebabCase('budgetOverview') // 'budget-overview' */
export function toKebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase();
}

/** Checks whether a path exists on disk, including broken symlinks. @example pathExists('/missing') // false */
export function pathExists(targetPath: string): boolean {
  try {
    lstatSync(targetPath);
    return true;
  } catch (cause) {
    if (cause instanceof Error && 'code' in cause && cause.code === 'ENOENT') return false;
    throw cause;
  }
}
