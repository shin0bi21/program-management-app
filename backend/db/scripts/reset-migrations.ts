#!/usr/bin/env node

/**
 * RESET MIGRATIONS — collapse incremental SQL migrations into a fresh init.sql baseline.
 *
 * Builds a disposable temporary database from the current SQL catalog, dumps fresh
 * schema/init.sql and data/init.sql files, verifies a second fresh database matches both
 * schema and seed rows, writes baseline.json.replaces, and removes retired migration files.
 * Never stops, freezes, or mutates your running application database; existing databases
 * with matching history auto-adopt the new baseline on their next `db:migrate`.
 *
 * See usage() for commands, options, and prerequisites.
 */

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { requireEnv } from '../../src/common/utils/env.ts';
import { databaseEnvironment } from './helpers/database-environment.ts';
import {
  INIT_FILES,
  INIT_FILE_PATHS,
  calculateChecksum,
  listMigrationFiles,
  migrationFilePath,
  type AppliedMigration,
} from './helpers/read-migrations.ts';

const SEED_TABLES = [
  'public.user_roles',
  'public.user_permissions',
  'public.user_role_has_permissions',
  'public.program_categories',
] as const;

const FRESH_INSTALL_SEED_HEADING =
  '-- Seed required application records from tables that also hold business data.';

interface CliOptions {
  force: boolean;
  help: boolean;
}

class UsageError extends Error {}

/**
 * Collapses the current migration catalog into fresh init files using disposable temporary databases.
 * @example // npm run db:reset-migrations -- --help prints usage without connecting to PostgreSQL.
 */
function main(): void {
  // 1. Validate arguments before touching the filesystem or PostgreSQL.
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }

  const databaseUrl = requireEnv('DATABASE_URL');
  const dbRoot = process.env.MIGRATION_FILES_ROOT || path.join(import.meta.dirname, '..');

  // 2. Collect the current catalog, retired checksums, and preserved fresh-install seed SQL.
  const allFiles = listMigrationFiles(dbRoot);
  const incrementalFiles = allFiles.filter(file => !INIT_FILE_PATHS.some(initFile => initFile === file));
  if (!incrementalFiles.length && !options.force) {
    throw new Error('No incremental migrations to collapse. Pass --force to re-dump init files anyway.');
  }

  const replaces: AppliedMigration[] = allFiles
    .map(version => ({ version, checksum: calculateChecksum(migrationFilePath(dbRoot, version)) }))
    .sort((left, right) => {
      if (left.version < right.version) return -1;
      if (left.version > right.version) return 1;
      return 0;
    });
  const freshInstallSeed = readFreshInstallSeed(dbRoot, allFiles);

  // 3. Build, dump, and verify in disposable databases; always clean them up in finally.
  const runId = randomBytes(6).toString('hex');
  const buildDb = `collapse_build_${runId}`;
  const verifyDb = `collapse_verify_${runId}`;
  const workDir = mkdtempSync(path.join(tmpdir(), 'reset-migrations-'));

  try {
    console.log(`Building disposable database from ${allFiles.length} migration file(s)...`);
    createDatabase(databaseUrl, buildDb);
    for (const version of allFiles) {
      runSqlFile(databaseUrl, buildDb, migrationFilePath(dbRoot, version));
    }

    console.log('Exporting fresh schema/init.sql and data/init.sql...');
    const schemaPath = path.join(workDir, 'schema.sql');
    const dataPath = path.join(workDir, 'data.sql');
    const schemaSql = pgDump(databaseUrl, buildDb, ['--schema-only']);
    let dataSql = pgDump(databaseUrl, buildDb, [
      '--data-only',
      '--inserts',
      ...SEED_TABLES.flatMap(table => ['--table', table]),
    ]);
    if (freshInstallSeed) {
      dataSql = `${dataSql.trimEnd()}\n\n${freshInstallSeed}\n`;
    }
    writeFileSync(schemaPath, schemaSql, 'utf8');
    writeFileSync(dataPath, dataSql, 'utf8');

    console.log('Verifying fresh-install round-trip against a second disposable database...');
    createDatabase(databaseUrl, verifyDb);
    runSqlFile(databaseUrl, verifyDb, schemaPath);
    runSqlFile(databaseUrl, verifyDb, dataPath);

    const verifySchemaSql = pgDump(databaseUrl, verifyDb, ['--schema-only']);
    if (normalizeDump(schemaSql) !== normalizeDump(verifySchemaSql)) {
      throw new Error('Round-trip schema verification failed: replayed schema differs from source.');
    }
    if (seedFingerprint(databaseUrl, buildDb) !== seedFingerprint(databaseUrl, verifyDb)) {
      throw new Error('Round-trip seed verification failed: replayed seed rows differ from source.');
    }

    // 4. Publish the verified baseline files and remove retired increments.
    writeFileSync(migrationFilePath(dbRoot, INIT_FILES.schema), schemaSql, 'utf8');
    writeFileSync(migrationFilePath(dbRoot, INIT_FILES.data), dataSql, 'utf8');
    writeFileSync(path.join(dbRoot, 'baseline.json'), `${JSON.stringify({ replaces }, null, 2)}\n`, 'utf8');
    for (const version of incrementalFiles) {
      unlinkSync(migrationFilePath(dbRoot, version));
    }

    console.log(`\nCollapsed ${allFiles.length} file(s) (${incrementalFiles.length} retired increment(s)) into schema/init.sql and data/init.sql.`);
    console.log('Updated backend/db/baseline.json with the retired history bridge.');
    console.log('Run `npm run db:migrate` (and `npm run db:migrate:test`) to adopt the new baseline locally.\n');
  } finally {
    dropDatabaseIfExists(databaseUrl, verifyDb);
    dropDatabaseIfExists(databaseUrl, buildDb);
    rmSync(workDir, { recursive: true, force: true });
  }
}

/**
 * Parses CLI options and rejects unknown flags before connecting to PostgreSQL.
 * @example parseArgs(['--force']).force // true
 */
function parseArgs(args: string[]): CliOptions {
  const unknown = args.find(arg => !['--force', '-h', '--help'].includes(arg));
  if (unknown) throw new UsageError(`Unknown argument: ${unknown}\n\n${usage()}`);
  return {
    force: args.includes('--force'),
    help: args.includes('-h') || args.includes('--help'),
  };
}

/**
 * Supplies the CLI reference without accessing the database.
 * @example usage().includes('--force') // true
 */
function usage(): string {
  return `Usage: npm run db:reset-migrations [-- [--force] [--help]]

  --force     Re-dump init files even when no incremental migrations exist.
  -h, --help  Show help without connecting to PostgreSQL.

Requires DATABASE_URL, psql, and pg_dump. Uses disposable temporary databases and
never stops or modifies your running application database.`;
}

/**
 * Reads the latest fresh-install seed block in migration order, trimmed for clean appending.
 * @example readFreshInstallSeed('/empty/db', []) // ''
 */
export function readFreshInstallSeed(root: string, orderedVersions: string[]): string {
  for (const version of [...orderedVersions].reverse()) {
    const contents = readFileSync(migrationFilePath(root, version), 'utf8');
    const seedStart = contents.indexOf(FRESH_INSTALL_SEED_HEADING);
    if (seedStart >= 0) return contents.slice(seedStart).trim();
  }
  return '';
}

/**
 * Removes pg_dump comments and randomized psql restriction keys so equivalent schemas compare equal.
 * @example normalizeDump('-- header\nSELECT 1;\n') // 'SELECT 1;'
 */
export function normalizeDump(sql: string): string {
  return sql
    .split('\n')
    .filter(line => !line.startsWith('--') && !/^\\(?:un)?restrict\b/.test(line))
    .join('\n')
    .trim();
}

/**
 * Creates a clean empty database from template0 on the target PostgreSQL server.
 * @example createDatabase(databaseUrl, 'collapse_build_123456')
 */
function createDatabase(databaseUrl: string, databaseName: string): void {
  runPsqlCommand(databaseUrl, 'postgres', `CREATE DATABASE "${databaseName}" TEMPLATE template0;`);
}

/**
 * Drops a disposable temporary database, terminating any lingering sessions.
 * @example dropDatabaseIfExists(databaseUrl, 'collapse_build_123456')
 */
function dropDatabaseIfExists(databaseUrl: string, databaseName: string): void {
  try {
    runPsqlCommand(databaseUrl, 'postgres', `DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE);`);
  } catch {
    // Cleanup is best-effort so an earlier error is not masked.
  }
}

/**
 * Executes a single SQL command against the specified database via psql.
 * @example runPsqlCommand(databaseUrl, 'postgres', 'SELECT 1;')
 */
function runPsqlCommand(databaseUrl: string, databaseName: string, command: string): string {
  return execFileSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', command], {
    encoding: 'utf8',
    env: databaseEnvironment(databaseUrl, databaseName),
  }).trim();
}

/**
 * Runs a SQL file inside a single PostgreSQL transaction via psql.
 * @example runSqlFile(databaseUrl, 'collapse_build_123456', '/path/to/init.sql')
 */
function runSqlFile(databaseUrl: string, databaseName: string, filePath: string): void {
  execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-f', filePath], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: databaseEnvironment(databaseUrl, databaseName),
  });
}

/**
 * Runs pg_dump without owner or privilege statements and returns the exported SQL text.
 * @example pgDump(databaseUrl, 'collapse_build_123456', ['--schema-only'])
 */
function pgDump(databaseUrl: string, databaseName: string, flags: string[]): string {
  return execFileSync('pg_dump', ['--no-owner', '--no-privileges', ...flags], {
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
    env: databaseEnvironment(databaseUrl, databaseName),
  });
}

/**
 * Computes a deterministic JSON snapshot of all fresh-install seed tables, the Operations program row, and its category links.
 * @example seedFingerprint(databaseUrl, 'collapse_build_123456')
 */
function seedFingerprint(databaseUrl: string, databaseName: string): string {
  const queries = [
    ...SEED_TABLES.map(table =>
      `SELECT '${table}', coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) FROM ${table} t`,
    ),
    `SELECT 'public.programs', coalesce(jsonb_agg(jsonb_build_object('title', title, 'type', type, 'enrollment_required', enrollment_required) ORDER BY title), '[]'::jsonb) FROM public.programs`,
    `SELECT 'public.program_has_categories', coalesce(jsonb_agg(jsonb_build_object('program', program.title, 'category', link.category_id) ORDER BY program.title, link.category_id), '[]'::jsonb) FROM public.program_has_categories link JOIN public.programs program ON program.id = link.program_id`,
  ];
  return runPsqlCommand(databaseUrl, databaseName, queries.join(' UNION ALL ') + ';');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = error instanceof UsageError ? 2 : 1;
  }
}
