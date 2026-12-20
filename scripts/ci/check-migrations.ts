#!/usr/bin/env node

// Reject edits to committed migrations without changing files; see usage() for options.
// Flow: 1. Validate options and the comparison base. 2. Diff migration files against the merge base. 3. Report findings.

import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { readBaseline, type Baseline } from '../../backend/db/scripts/helpers/read-migrations.ts';
import { gitRaw, resolveDefaultBase, resolveMergeBase } from '../shared/git.ts';

const REPO_ROOT = resolve(import.meta.dirname, '../..');
const MIGRATION_PATHS = ['backend/db/schema', 'backend/db/data'];

type CheckOptions =
  | { mode: 'help' }
  | { mode: 'check'; baseRef: string };

interface NameStatus {
  status: string;
  file: string;
}

class UsageError extends Error {}

/**
 * Compares migration history with the merge base and sets exitCode 1 when a committed migration changed.
 * @example // node scripts/ci/check-migrations.ts --help prints usage without reading history.
 */
function main(): void {
  // 1. Validate options and the comparison base before reading history.
  const options = parseArgs(process.argv.slice(2));
  if (options.mode === 'help') {
    console.log(usage());
    return;
  }

  let mergeBase: string;
  try {
    mergeBase = resolveMergeBase(REPO_ROOT, options.baseRef);
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }

  // 2. Report every modified or deleted committed migration, or successful completion.
  const violations = findMigrationViolations(mergeBase);
  if (violations.length) {
    console.error(`Migration history check failed (${violations.length}):`);
    for (const violation of violations) console.error(`  - ${violation}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Migration history check passed against ${options.baseRef}.`);
}

/**
 * Parses an optional base revision and rejects any other argument before reading history.
 * @example parseArgs(['origin/main']) // { mode: 'check', baseRef: 'origin/main' }
 */
function parseArgs(argv: string[]): CheckOptions {
  if (argv.length === 1 && (argv[0] === '-h' || argv[0] === '--help')) return { mode: 'help' };
  if (argv.length > 1 || argv[0]?.startsWith('-')) throw new UsageError(usage());
  return { mode: 'check', baseRef: argv[0] ?? resolveDefaultBase(REPO_ROOT, 'CHECK_MIGRATIONS_BASE_REF') };
}

/**
 * Supplies the command, its comparison-base defaults, and the baseline exemption.
 * @example usage().includes('BASE_REF') // true
 */
function usage(): string {
  return `Usage: node scripts/ci/check-migrations.ts [BASE_REF]

Fails when a committed SQL file under backend/db/schema or backend/db/data is
modified or deleted. Branch-new migrations stay editable. A retired migration or
regenerated init.sql passes only when baseline.json lists its previous checksum.
Reads committed, staged, and working-tree changes without changing files.

  BASE_REF    Compare with the merge base of this revision. Defaults to
              CHECK_MIGRATIONS_BASE_REF, origin/develop, remote HEAD, or HEAD.
  -h, --help  Show this help.`;
}

/**
 * Lists committed SQL files modified or deleted since mergeBase, exempting only checksum-verified baseline replacements.
 * Diffing directly against mergeBase keeps branch-new uncommitted migrations editable before shipping.
 * @example findMigrationViolations(resolveMergeBase(REPO_ROOT, 'HEAD')) // [] when migration files are unchanged
 */
function findMigrationViolations(mergeBase: string): string[] {
  let baseline: Baseline | null = null;
  try {
    baseline = readBaseline(resolve(REPO_ROOT, 'backend/db'));
  } catch {
    // An invalid baseline cannot exempt a committed migration from immutability.
  }

  // Diff both working tree and index directly against mergeBase using NUL records.
  const entries = [
    ...parseNameStatusZ(gitRaw(REPO_ROOT, ['diff', '--no-renames', '--name-status', '-z', mergeBase, '--', ...MIGRATION_PATHS])),
    ...parseNameStatusZ(gitRaw(REPO_ROOT, ['diff', '--no-renames', '--name-status', '-z', '--cached', mergeBase, '--', ...MIGRATION_PATHS])),
  ];

  const violations: string[] = [];
  const seen = new Set<string>();
  for (const { status, file } of entries) {
    const key = `${status}\0${file}`;
    if (seen.has(key) || !file.endsWith('.sql')) continue;
    seen.add(key);

    // Exempt replaced artifacts only when a previous checksum at mergeBase or HEAD matches the baseline.
    const replaceable = status === 'D' || (status === 'M' && /\/(schema|data)\/init\.sql$/.test(file));
    if (replaceable && baseline) {
      const version = file.replace(/^backend\/db\//, '');
      const replaced = [mergeBase, 'HEAD'].some(revision => {
        try {
          const previous = gitRaw(REPO_ROOT, ['show', `${revision}:${file}`]);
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

  return violations;
}

/**
 * Parses NUL-delimited `git diff --no-renames --name-status -z` output into status/file pairs.
 * @example parseNameStatusZ('M\0backend/db/schema/init.sql\0') // [{ status: 'M', file: 'backend/db/schema/init.sql' }]
 */
function parseNameStatusZ(output: string): NameStatus[] {
  const tokens = output.split('\0').filter(Boolean);
  const results: NameStatus[] = [];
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
