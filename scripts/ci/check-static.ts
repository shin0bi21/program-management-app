#!/usr/bin/env node

/**
 * CHECK STATIC — validate shell scripts, lint, typecheck scripts, and verify scaffold output.
 *
 * Flow (see main()):
 *   1. Validate CLI arguments and handle help
 *   2. Discover shell scripts under scripts/
 *   3. Run bash -n and ShellCheck on discovered shell scripts
 *   4. Run ESLint and repository script typechecking
 *   5. Verify generated frontend components
 *
 * Requires bash, shellcheck, and npm. No files are modified.
 * See usage() for CLI options.
 */

import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

interface CliOptions {
  help: boolean;
}

class CliUsageError extends Error {}

/**
 * Validates CLI options, then runs shell, lint, type, and scaffold checks.
 * @returns Nothing; prints help instead when requested without running checks.
 * @throws CliUsageError for unknown flags or Error when a check or prerequisite fails.
 * @example // With process.argv ending in ['--help'], main() prints usage without running checks.
 */
function main(): void {
  // Step 1. Validate arguments before inspecting files or running tools.
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }

  // Step 2. Discover shell scripts under scripts/ and reject an empty inventory.
  const shellFiles = discoverShellScripts(resolve(REPO_ROOT, 'scripts'));
  if (shellFiles.length === 0) {
    throw new Error('No shell scripts found under scripts/.');
  }

  // Step 3. Validate shell syntax and ShellCheck rules.
  console.log('Checking shell syntax...');
  runCommand('bash', ['-n', ...shellFiles]);

  console.log('Running ShellCheck...');
  runShellCheck(shellFiles);

  // Step 4. Lint application and script sources, then typecheck repository scripts.
  console.log('Running ESLint...');
  runCommand('npm', ['run', 'lint']);

  console.log('Type-checking repository scripts...');
  runCommand('npm', ['run', 'typecheck']);

  console.log('Checking generated frontend components...');
  runCommand(process.execPath, ['--test', 'scripts/scaffold/frontend/page-message-shape.test.ts']);

  console.log('Static checks passed!');
}

/**
 * Parses CLI flags, allowing only help options.
 * @param args - CLI tokens after the script path.
 * @returns Parsed CLI options.
 * @throws CliUsageError when an unknown argument is passed.
 * @example parseArgs([]).help // false
 */
function parseArgs(args: string[]): CliOptions {
  const unknown = args.find(argument => argument !== '-h' && argument !== '--help');
  if (unknown) {
    throw new CliUsageError(`Unknown argument: ${unknown}`);
  }

  return { help: args.includes('-h') || args.includes('--help') };
}

/**
 * Supplies the CLI reference without running any checks.
 * @returns Help text describing the static check phases and prerequisites.
 * @example usage().includes('--help') // true
 */
function usage(): string {
  return `Usage: node scripts/ci/check-static.ts [-h | --help]

Run repository static checks from the project root:
  1. bash -n syntax check on scripts/**/*.sh
  2. shellcheck analysis on scripts/**/*.sh
  3. npm run lint (ESLint across frontend, backend, and scripts)
  4. npm run typecheck (TypeScript check for scripts)
  5. Verify generated frontend components

  -h, --help  Show this help without running checks.

Requires bash, shellcheck, and npm.`;
}

/**
 * Recursively finds all .sh files beneath a directory, sorted relative to the repository root.
 * @param directory - Absolute directory path to walk.
 * @returns Sorted repository-relative paths to discovered shell scripts.
 * @example discoverShellScripts(resolve(REPO_ROOT, 'scripts')).length > 0 // true
 */
function discoverShellScripts(directory: string): string[] {
  const results: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...discoverShellScripts(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.sh')) {
      results.push(relative(REPO_ROOT, fullPath));
    }
  }

  return results.sort();
}

/**
 * Runs ShellCheck on all discovered shell scripts with a clear message if unavailable.
 * @param shellFiles - Repository-relative shell script paths to lint.
 * @throws Error when shellcheck is missing or reports issues.
 * @example // runShellCheck(['scripts/ci/test-deploy.sh'])
 */
function runShellCheck(shellFiles: string[]): void {
  try {
    runCommand('shellcheck', shellFiles);
  } catch (error) {
    if (isCommandNotFound(error)) {
      throw new Error('shellcheck is required', { cause: error });
    }
    throw error;
  }
}

/**
 * Executes a repository-root command synchronously with inherited stdio.
 * @param command - Binary name to execute without a shell.
 * @param args - Argument list forwarded verbatim to the binary.
 * @throws Error when the command fails or exits nonzero.
 * @example // runCommand('npm', ['run', 'typecheck'])
 */
function runCommand(command: string, args: string[]): void {
  execFileSync(command, args, { cwd: REPO_ROOT, stdio: 'inherit' });
}

/**
 * Detects an ENOENT spawn error indicating a missing CLI binary.
 * @param error - Unknown error thrown by execFileSync.
 * @returns True when the error indicates the binary could not be found.
 * @example isCommandNotFound(Object.assign(new Error(), { code: 'ENOENT' })) // true
 */
function isCommandNotFound(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    if (error instanceof CliUsageError) {
      console.error(`ERROR: ${error.message}`);
      console.error(usage());
      process.exitCode = 2;
    } else if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
      process.exitCode = error.status;
    } else {
      console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
}
