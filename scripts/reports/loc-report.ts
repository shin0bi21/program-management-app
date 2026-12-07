#!/usr/bin/env node

/**
 * LOC REPORT — count repository lines by folder scope and file type, separating TS/TSX tests.
 *
 * Flow (see main()):
 *   1. Validate arguments: resolve folder scopes (layer 1) and file types (layer 2)
 *   2. Discover tracked and nonignored untracked files, filtered by folder scope
 *   3. Count lines by file type, separating TS/TSX source and tests
 *   4. Print the scope and category totals
 *
 * Requires Git. Scans tracked and nonignored untracked regular files, excluding
 * dependency/build directories and symlinks. TS/TSX .test and .spec files have
 * separate rows. No files are changed.
 *
 * Blank lines are always excluded. Comments are excluded using line
 * prefixes and block endings, without parsing strings, templates, or Markdown
 * code fences; a comment block's closing line is excluded even if code follows.
 * See usage() for parameter details and examples.
 */

// ============================================================================
// 1. Imports and report contracts
// ============================================================================

import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = resolve(import.meta.dirname, '../..');
const EXCLUDED_DIRECTORIES = new Set(['.git', 'node_modules', 'dist', 'build']);

const FOLDER_SCOPES: Record<string, string> = {
  frontend: 'frontend/',
  backend: 'backend/',
  scripts: 'scripts/',
  docs: 'docs/',
};

const LABELS: Record<string, string> = {
  ts: 'TypeScript (.ts)',
  tsx: 'React (.tsx)',
  css: 'CSS (.css)',
  sql: 'SQL (.sql)',
  sh: 'Shell (.sh)',
  md: 'Docs (.md)',
};

interface ReportOptions {
  scopes: string[];
  extensions: string[];
  help: boolean;
}

interface CommentState {
  blockCommentEnd: string | null;
}

interface ReportRow {
  label: string;
  lines: number;
}

// ============================================================================
// 2. Main workflow
// ============================================================================

/**
 * Reads process arguments, discovers scoped files, counts lines, and prints the LOC report.
 * @returns Nothing; prints help instead when requested, without scanning repository files.
 * @throws Argument, Git, and filesystem errors for the entrypoint to report with exit status 1.
 * @example // With process.argv ending in ['--help'], main() prints usage without counting files.
 */
function main(): void {
  // Step 1. Validate folder-scope and file-type arguments before reading repository files.
  // npm consumes bare --flag arguments before `--` and exposes them via npm_config_*.
  const options = parseArgs([...npmConfigFlags(process.env), ...process.argv.slice(2)]);

  if (options.help) {
    console.log(usage());
    return;
  }

  // Step 2. Discover files in the selected folders and count each matching file type once.
  const rows = collectRows(REPO_ROOT, options);

  // Step 3. Print the active scope, category breakdown, and total.
  console.log(formatReport(rows, options.scopes));
}

// ============================================================================
// 3. CLI arguments
// ============================================================================

/**
 * Reads known filter flags that npm consumed before `--` and exposed via `npm_config_*`.
 * @param env - Process environment from an npm lifecycle run.
 * @returns Synthetic `--flag` tokens for any enabled folder, type, or `--all` flag.
 * @example npmConfigFlags({ npm_config_frontend: 'true', npm_config_all: 'true' }) // ['--all', '--frontend']
 */
function npmConfigFlags(env: NodeJS.ProcessEnv): string[] {
  const flags: string[] = [];

  if (env.npm_config_all === 'true') flags.push('--all');

  for (const name of [...Object.keys(FOLDER_SCOPES), ...Object.keys(LABELS)]) {
    if (env[`npm_config_${name}`] === 'true') {
      flags.push(`--${name}`);
    }
  }

  return flags;
}

/**
 * Resolves layer 1 (folder scopes) and layer 2 (file types) from CLI flags.
 * @param args - CLI tokens after the script name, including any npm-forwarded flags.
 * @returns Selected folder scopes, extensions, and whether help was requested.
 * @throws When an argument is unknown.
 * @example parseArgs([]) // { scopes: [], extensions: ['ts', 'tsx'], help: false }
 * @example parseArgs(['--frontend', '--all']).scopes // ['frontend']
 * @example parseArgs(['--scripts', '--sh']).extensions // ['sh']
 */
function parseArgs(args: string[]): ReportOptions {
  const filters = args.filter(argument => argument !== '-h' && argument !== '--help');

  // Step 1. Classify each flag into folder scope (layer 1) or file type (layer 2).
  const selectedScopes = new Set<string>();
  const selectedExtensions = new Set<string>();
  let includeAllTypes = false;

  for (const filter of filters) {
    if (filter === '--all') {
      includeAllTypes = true;
      continue;
    }

    if (!filter.startsWith('--')) {
      throw new Error(`Unknown argument: ${filter}`);
    }

    const name = filter.slice(2);

    if (Object.hasOwn(FOLDER_SCOPES, name)) {
      selectedScopes.add(name);
      continue;
    }

    if (Object.hasOwn(LABELS, name)) {
      selectedExtensions.add(name);
      continue;
    }

    throw new Error(`Unknown argument: ${filter}`);
  }

  // Step 2. Resolve file types independently from folder scope.
  const extensions = resolveExtensions(selectedExtensions, includeAllTypes);

  return {
    scopes: [...selectedScopes],
    extensions,
    help: args.includes('-h') || args.includes('--help'),
  };
}

/**
 * Resolves the effective file-type list from explicit flags or the default TS/TSX selection.
 * @param selectedExtensions - Explicit file-type flags provided by the caller.
 * @param includeAllTypes - Whether --all was requested.
 * @returns Ordered list of extensions to count.
 * @example resolveExtensions(new Set(), false) // ['ts', 'tsx']
 */
function resolveExtensions(selectedExtensions: Set<string>, includeAllTypes: boolean): string[] {
  if (includeAllTypes) {
    return Object.keys(LABELS);
  }

  if (selectedExtensions.size > 0) {
    return [...selectedExtensions];
  }

  return ['ts', 'tsx'];
}

/**
 * Supplies commands and options for the CLI help output.
 * @returns Help text without printing it or scanning repository files.
 * @example usage().includes('--frontend') // true
 */
function usage(): string {
  return `Commands:
  npm run report:loc                         Count TS/TSX source and tests across all folders.
  npm run report:loc --all                   Count all supported types across all folders.
  npm run report:loc -- --frontend           Count TS/TSX inside frontend/.
  npm run report:loc -- --frontend --all     Count all supported types inside frontend/.
  npm run report:loc -- --backend --sql      Count SQL inside backend/.
  npm run report:loc -- --scripts --sh       Count shell scripts inside scripts/.
  npm run report:loc -- --docs --all         Count all supported types inside docs/.
  npm run report:loc -- --help               Show this help (-h also works).

Folder filters (layer 1): --frontend, --backend, --scripts, --docs (default: all folders).
Type filters   (layer 2): --ts, --tsx, --css, --sql, --sh, --md, --all (default: --ts --tsx).
Note: pass \`--\` before flags with npm (bare \`--all\`, \`--frontend\`, \`--backend\`, \`--scripts\`, \`--docs\` also work).
Requires Git. Excludes blank and comment lines; separates TS/TSX source and tests.`;
}

// ============================================================================
// 4. Report collection
// ============================================================================

/**
 * Counts selected repository file types within the chosen folder scopes, separating TS/TSX tests.
 * @param repoRoot - Repository directory to inspect without changing files.
 * @param options - Selected folder scopes and extensions; help is handled by the CLI.
 * @returns Rows in extension order, with a test row after each TS/TSX source row.
 * @throws When repository discovery or file reading fails.
 * @example collectRows(repoRoot, { scopes: [], extensions: [], help: false }) // []
 */
export function collectRows(repoRoot: string, options: ReportOptions): ReportRow[] {
  // Step 1. Discover repository files and narrow to the requested folder scopes.
  const scopedFiles = filterFilesByScopes(repositoryFiles(repoRoot), options.scopes);

  // Step 2. Allocate source and test totals for each selected file type.
  const counts = new Map(options.extensions.map(extension => [extension, { source: 0, tests: 0 }]));

  // Step 3. Count each matching file under its source or test owner.
  for (const path of scopedFiles) {
    const extension = extname(path).slice(1);
    const count = counts.get(extension);

    if (!count) continue;

    const text = readFileSync(resolve(repoRoot, path), 'utf8');
    const lines = countLines(text, extension);
    const isTest = /\.(?:test|spec)\.(?:ts|tsx)$/.test(path);

    if (isTest) {
      count.tests += lines;
    } else {
      count.source += lines;
    }
  }

  // Step 4. Preserve extension order, placing TS/TSX test totals after source totals.
  const rows: ReportRow[] = [];

  for (const [extension, count] of counts) {
    rows.push({ label: LABELS[extension] ?? `.${extension}`, lines: count.source });
    if (extension === 'ts' || extension === 'tsx') {
      rows.push({ label: `Tests (.${extension})`, lines: count.tests });
    }
  }

  return rows;
}

/**
 * Filters repository-relative paths to the selected top-level folder scopes.
 * @param paths - Repository-relative file paths.
 * @param scopes - Selected scope keys from FOLDER_SCOPES; empty keeps all paths.
 * @returns Paths matching at least one selected folder prefix, or all paths when unscoped.
 * @example filterFilesByScopes(['frontend/src/a.ts', 'backend/src/b.ts'], ['frontend']) // ['frontend/src/a.ts']
 */
function filterFilesByScopes(paths: string[], scopes: string[]): string[] {
  if (scopes.length === 0) return paths;

  const prefixes = scopes.map(scope => FOLDER_SCOPES[scope]).filter(Boolean);

  return paths.filter(path => prefixes.some(prefix => path.startsWith(prefix)));
}

/**
 * Lists existing regular files from Git's tracked and nonignored untracked paths.
 * @param repoRoot - Repository directory used for Git commands and relative paths.
 * @returns Unique repository-relative paths, excluding dependency/build folders and symlinks.
 * @throws When Git discovery or filesystem inspection fails.
 * @example repositoryFiles(repoRoot).includes('node_modules/pkg/index.ts') // false
 */
function repositoryFiles(repoRoot: string): string[] {
  // 1. Discover tracked and untracked paths using the repository ignore files.
  const args = ['ls-files', '--cached', '--others', '--exclude-standard', '-z'];

  for (const ignoreFile of ['.codexignore', '.openaiignore']) {
    if (existsSync(resolve(repoRoot, ignoreFile))) {
      args.push(`--exclude-from=${ignoreFile}`);
    }
  }

  const output = execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' });

  // Git's NUL separators preserve filenames containing spaces or newlines.
  const paths = [...new Set(output.split('\0').filter(Boolean))];

  // 2. Exclude dependencies, build outputs, missing files, and symlinks.
  return paths.filter(path => {
    const isExcluded = path.split('/').some(part => EXCLUDED_DIRECTORIES.has(part));

    if (isExcluded) return false;

    const absolutePath = resolve(repoRoot, path);

    return existsSync(absolutePath) && lstatSync(absolutePath).isFile();
  });
}

// ============================================================================
// 5. Line counting
// ============================================================================

/**
 * Counts nonblank lines in text, excluding comment lines by file type.
 * @param text - File contents; comment detection uses trimmed line prefixes, not a parser.
 * @param extension - Lowercase extension without a dot; unknown types only skip blank lines.
 * @returns A non-negative line count; inline comments on code lines do not remove the line.
 * @example countLines('// heading\nconst x = 1;\n', 'ts') // 1
 */
function countLines(text: string, extension: string): number {
  const commentState: CommentState = { blockCommentEnd: null };
  let total = 0;

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();

    if (!line || isComment(line, extension, commentState)) continue;

    total += 1;
  }

  return total;
}

/**
 * Checks whether a line is a comment and updates the file's block-comment state.
 * @param line - Trimmed, nonblank line, supplied in file order.
 * @param extension - Lowercase extension without a dot; unknown types have no comment syntax.
 * @param state - Mutable block state shared across lines of one file.
 * @returns Whether to exclude the entire line, including a block's closing line.
 * @example isComment('// heading', 'ts', { blockCommentEnd: null }) // true
 * @example isComment('# shell comment', 'sh', { blockCommentEnd: null }) // true
 * @example isComment('SELECT 1;', 'sql', { blockCommentEnd: null }) // false
 */
function isComment(line: string, extension: string, state: CommentState): boolean {
  // A block that started on a comment line excludes its entire closing line too.
  if (state.blockCommentEnd) {
    if (line.includes(state.blockCommentEnd)) {
      state.blockCommentEnd = null;
    }
    return true;
  }

  const supportsSlashComments = extension === 'ts' || extension === 'tsx';
  const isSingleLineComment = (supportsSlashComments && line.startsWith('//'))
    || (extension === 'sql' && line.startsWith('--'))
    || (extension === 'sh' && line.startsWith('#'));

  if (isSingleLineComment) return true;

  const supportsBlockComments = supportsSlashComments || extension === 'css' || extension === 'sql';
  const startsBlockComment = supportsBlockComments && (line.startsWith('/*')
    || (extension === 'tsx' && line.startsWith('{/*')));

  if (startsBlockComment) {
    if (!line.includes('*/')) {
      state.blockCommentEnd = '*/';
    }
    return true;
  }

  if (extension === 'md' && line.startsWith('<!--')) {
    if (!line.includes('-->')) {
      state.blockCommentEnd = '-->';
    }
    return true;
  }

  return false;
}

// ============================================================================
// 6. Report formatting
// ============================================================================

/**
 * Formats rows as a table with the active folder scope, counting policy, and summed total.
 * @param rows - Report labels and non-negative line counts in display order.
 * @param scopes - Active folder scopes; empty indicates all repository folders.
 * @returns Report text with leading/trailing newlines; does not print or recount files.
 * @example formatReport([], []).includes('TOTAL                     0') // true
 */
function formatReport(rows: ReportRow[], scopes: string[]): string {
  // 1. Describe the active scope and counting policy, then compute the combined total.
  const scopeLabel = scopes.length > 0 ? scopes.join(', ') : 'all folders';
  const scopeLine = `Scope: ${scopeLabel}`;
  const note = 'Excludes blank lines and lines starting or continuing comments.';

  const divider = formatRow('--------------------', '------');
  const total = rows.reduce((sum, row) => sum + row.lines, 0);

  // 2. Align category rows and the total using the same column format.
  return [
    '', scopeLine, note,
    formatRow('Type', 'Lines'), divider,
    ...rows.map(row => formatRow(row.label, row.lines)),
    divider, formatRow('TOTAL', total), '',
  ].join('\n');
}

/**
 * Pads label and value into the table's two columns without truncating either.
 * @returns A label padded to at least 20 characters, a space, and a value padded to at least 6.
 * @example formatRow('', '').length // 27
 */
function formatRow(label: string, value: string | number): string {
  return `${label.padEnd(20)} ${String(value).padStart(6)}`;
}

// ============================================================================
// 7. Entrypoint
// ============================================================================

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
