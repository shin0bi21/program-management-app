#!/usr/bin/env node

// Inspect repository patterns without changing files; see usage() for commands.
// Flow: 1. Validate options. 2. Discover files. 3. Apply owner rules. 4. Report findings.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { readBaseline } from '../../backend/db/scripts/helpers/read-migrations.ts';
import { gitRaw, listRepositoryFiles, resolveDefaultBase, resolveMergeBase } from '../shared/git.ts';
import { checkAuditColumns } from './backend/auditColumns.ts';
import { checkBackendRoutes } from './backend/routes.ts';
import { checkCentralizedHttp } from './frontend/data.ts';
import { checkFrontendOwnership } from './frontend/ownership.ts';
import { checkStylesheetFormat } from './frontend/stylesheets.ts';
import { collectRoutePageDirectories } from './frontend/shared.ts';
import type { Findings } from './utils.ts';

const REPO_ROOT = resolve(import.meta.dirname, '../..');
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx']);
const FRONTEND_STYLESHEET = /^frontend\/src\/.*\.css$/;

type CheckOptions =
  | { mode: 'help' }
  | { mode: 'all' }
  | { mode: 'changed'; baseRef: string };

interface EnforcementOptions {
  routePageDirectories?: string[];
}

class UsageError extends Error {}

/**
 * Discovers selected source files, reports pattern violations, and sets exitCode 1 when any rule fails.
 * @example // node scripts/patterns/run-pattern-checks.ts --help prints usage without inspecting files.
 */
function main(): void {
  const options = parseArgs(process.argv.slice(2));
  if (options.mode === 'help') {
    console.log(usage());
    return;
  }

  // 1. Collect repository layout once and resolve the selected target file set.
  const repositoryFiles = listRepositoryFiles(REPO_ROOT);
  const files = options.mode === 'all' ? repositoryFiles : collectChangedFiles(options.baseRef);
  const routePageDirectories = collectRoutePageDirectories(repositoryFiles);
  const violations: string[] = [];

  // 2. Inspect only existing TypeScript modules owned by frontend/src, backend/src/routes, or backend/src/services.
  for (const file of files) {
    if (!isCheckedSourcePath(file)) continue;
    const absolute = resolve(REPO_ROOT, file);
    if (!existsSync(absolute) || !statSync(absolute).isFile()) continue;
    const source = readFileSync(absolute, 'utf8');
    runEnforcementChecks(violations, file, source, REPO_ROOT, { routePageDirectories });
  }

  // 3. Validate migration history, then report all failures or successful completion.
  if (options.mode === 'changed') checkAppliedMigrations(violations, options.baseRef);
  if (violations.length) {
    console.error(`Pattern checks failed (${violations.length}):`);
    for (const violation of violations) console.error(`  - ${violation}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Pattern checks passed for ${files.length} ${options.mode === 'all' ? 'repository files' : `changes against ${options.baseRef}`}.`);
}

/**
 * Parses one supported mode and optional base; invalid combinations throw UsageError.
 * @example parseArgs(['--all']) // { mode: 'all' }
 */
function parseArgs(argv: string[]): CheckOptions {
  if (!argv.length) return { mode: 'changed', baseRef: resolveDefaultBase(REPO_ROOT, 'CHECK_PATTERNS_BASE_REF') };
  if (argv.length === 1 && (argv[0] === '-h' || argv[0] === '--help')) return { mode: 'help' };
  if (argv.length === 1 && argv[0] === '--all') return { mode: 'all' };
  if (argv[0] === '--changed' && argv.length <= 2) {
    if (argv[1]?.startsWith('-')) throw new UsageError(usage());
    return { mode: 'changed', baseRef: argv[1] ?? resolveDefaultBase(REPO_ROOT, 'CHECK_PATTERNS_BASE_REF') };
  }

  throw new UsageError(usage());
}

/**
 * Supplies supported pattern-check modes and comparison-base defaults.
 * @example usage().includes('--changed') // true
 */
function usage(): string {
  return `Usage: node scripts/patterns/run-pattern-checks.ts [--changed [BASE_REF] | --all]

  --changed   Check committed and working-tree changes (default).
  BASE_REF    Compare committed changes with this revision. Defaults to
              CHECK_PATTERNS_BASE_REF, origin/develop, remote HEAD, or HEAD.
  --all       Check every tracked and untracked repository source file.
  -h, --help  Show this help.`;
}

/**
 * Limits disk reads and AST parsing to TypeScript files under checked owner prefixes, plus frontend stylesheets.
 * @example isCheckedSourcePath('frontend/src/app/App.tsx') // true
 */
function isCheckedSourcePath(file: string): boolean {
  if (FRONTEND_STYLESHEET.test(file)) return true;
  if (!SOURCE_EXTENSIONS.has(extname(file))) return false;
  return file.startsWith('frontend/src/') || file.startsWith('backend/src/routes/') || file.startsWith('backend/src/services/');
}

/**
 * Collects unique branch and working-tree paths against a valid common ancestor.
 * @example collectChangedFiles('HEAD') // [] in a clean checkout
 */
function collectChangedFiles(baseRef: string): string[] {
  let mergeBase: string;
  try {
    mergeBase = resolveMergeBase(REPO_ROOT, baseRef);
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }

  const combined = [
    gitRaw(REPO_ROOT, ['diff', '--name-only', '-z', '--diff-filter=ACMRD', `${mergeBase}...HEAD`]),
    gitRaw(REPO_ROOT, ['diff', '--name-only', '-z', '--diff-filter=ACMRD']),
    gitRaw(REPO_ROOT, ['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMRD']),
    gitRaw(REPO_ROOT, ['ls-files', '--others', '--exclude-standard', '-z']),
  ].join('\0');

  return [...new Set(combined.split('\0').filter(Boolean))];
}

/**
 * Appends owner-specific findings for one repository-relative file and its complete source text.
 * @example runEnforcementChecks([], 'README.md', '# App', '/repo') // no findings
 */
export function runEnforcementChecks(
  violations: Findings,
  file: string,
  source: string,
  repoRoot: string,
  { routePageDirectories = [] }: EnforcementOptions = {},
): void {
  if (FRONTEND_STYLESHEET.test(file)) {
    checkStylesheetFormat(violations, file, source);
    return;
  }

  if (file.startsWith('frontend/src/')) {
    checkFrontendOwnership(violations, file, source, routePageDirectories, repoRoot);
    checkCentralizedHttp(violations, file, source);
  }

  if (file.startsWith('backend/src/routes/')) {
    checkBackendRoutes(violations, file, source);
  }

  if (file.startsWith('backend/src/services/')) {
    checkAuditColumns(violations, file, source);
  }
}

/**
 * Appends committed SQL history violations compared against mergeBase, allowing only checksum-verified baseline replacements.
 * Diffing directly against mergeBase ensures branch-new uncommitted migrations can still be edited before shipping.
 * @example checkAppliedMigrations([], 'HEAD') // leaves findings empty when migration files are unchanged
 */
function checkAppliedMigrations(violations: string[], baseRef: string): void {
  let mergeBase: string;
  try {
    mergeBase = resolveMergeBase(REPO_ROOT, baseRef);
  } catch {
    return;
  }

  let baseline: ReturnType<typeof readBaseline> = null;
  try {
    baseline = readBaseline(resolve(REPO_ROOT, 'backend/db'));
  } catch {
    // An invalid baseline cannot exempt a committed migration from immutability.
  }

  // Diff both working tree and index directly against mergeBase using NUL records.
  const paths = ['backend/db/schema', 'backend/db/data'];
  const entries = [
    ...parseNameStatusZ(gitRaw(REPO_ROOT, ['diff', '--no-renames', '--name-status', '-z', mergeBase, '--', ...paths])),
    ...parseNameStatusZ(gitRaw(REPO_ROOT, ['diff', '--no-renames', '--name-status', '-z', '--cached', mergeBase, '--', ...paths])),
  ];

  const seen = new Set<string>();
  for (const { status, file } of entries) {
    const key = `${status}\0${file}`;
    if (seen.has(key) || !file.endsWith('.sql')) continue;
    seen.add(key);

    // Exempt replaced artifacts only when their previous checksum at mergeBase matches the baseline.
    const replaceable = status === 'D' || (status === 'M' && /\/(schema|data)\/init\.sql$/.test(file));
    if (replaceable && baseline) {
      const version = file.replace(/^backend\/db\//, '');
      const replaced = [mergeBase, 'HEAD'].some(revision => {
        try {
          const previous = execFileSync('git', ['show', `${revision}:${file}`], {
            cwd: REPO_ROOT,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
          });
          const checksum = createHash('sha256').update(previous).digest('hex');
          return baseline.replaces.some(row => row.version === version && row.checksum === checksum);
        } catch {
          return false;
        }
      });
      if (replaced) continue;
    }

    if (status !== 'A') {
      violations.push(
        `${file} applied migrations are immutable; add a new migration instead of ${status === 'D' ? 'deleting' : 'modifying'} one.`,
      );
    }
  }
}

/**
 * Parses NUL-delimited `git diff --no-renames --name-status -z` output into status/file pairs.
 * @example parseNameStatusZ('M\0backend/db/schema/init.sql\0') // [{ status: 'M', file: 'backend/db/schema/init.sql' }]
 */
function parseNameStatusZ(output: string): Array<{ status: string; file: string }> {
  const tokens = output.split('\0').filter(Boolean);
  const results: Array<{ status: string; file: string }> = [];
  for (let index = 0; index + 1 < tokens.length; index += 2) {
    results.push({ status: tokens[index], file: tokens[index + 1] });
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error: unknown) {
    if (error instanceof UsageError) {
      console.error(error.message);
      process.exitCode = 2;
    } else {
      console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
}
