/**
 * Migration catalog shared by the schema runner, collapse script, and CI immutability check.
 * Resolves ledger versions against backend/db, reads the retired-history bridge in baseline.json,
 * and orders schema/data migrations in one stream. It never connects to a DB.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type InitFiles = {
  readonly schema: 'schema/init.sql';
  readonly data: 'data/init.sql';
};

export interface AppliedMigration {
  version: string;
  checksum: string | null;
}

export interface Baseline {
  replaces: AppliedMigration[];
}

export const INIT_FILES: InitFiles = {
  schema: 'schema/init.sql',
  data: 'data/init.sql',
};

export const INIT_FILE_PATHS = Object.values(INIT_FILES);

/**
 * Returns init files followed by increments in filename order; inconsistent layouts and duplicate filenames throw.
 * @example listMigrationFiles('/empty/db') // [] when no init or migration files exist
 */
export function listMigrationFiles(root: string): string[] {
  // 1. Validate init and legacy layout consistency.
  const baseline = readBaseline(root);
  const existingInit = INIT_FILE_PATHS.filter(file => fs.existsSync(path.join(root, file)));
  if (existingInit.length > 0 && existingInit.length < INIT_FILE_PATHS.length) {
    throw new Error('Both schema/init.sql and data/init.sql must exist together');
  }
  const hasInit = existingInit.length === INIT_FILE_PATHS.length;
  const legacy = listSqlFiles(root, 'migrations');
  if ((hasInit || baseline) && legacy.length) {
    throw new Error('Init files or baseline.json cannot coexist with legacy migration files');
  }

  // 2. Gather schema, data, and legacy files into one incremental stream.
  const incremental = [
    ...legacy,
    ...listSqlFiles(root, 'schema/migrations'),
    ...listSqlFiles(root, 'data/migrations'),
  ];

  // 3. Reject duplicate filenames across schema and data directories.
  const names = new Set<string>();
  for (const version of incremental) {
    const name = path.basename(version);
    if (names.has(name)) throw new Error(`Migration filenames must be unique across schema and data: ${name}`);
    names.add(name);
  }

  // 4. Order by filename and place init files before all increments.
  incremental.sort((left, right) => {
    const leftName = path.basename(left);
    const rightName = path.basename(right);
    if (leftName === rightName) return 0;
    return leftName < rightName ? -1 : 1;
  });
  return [...(hasInit ? INIT_FILE_PATHS : []), ...incremental];
}

/**
 * Reads and validates the retired-history bridge in baseline.json; absent manifests return null and invalid ones throw.
 * @example readBaseline('/empty/db') // null when baseline.json does not exist
 */
export function readBaseline(root: string): Baseline | null {
  // 1. Return no baseline when the manifest is absent.
  const filename = path.join(root, 'baseline.json');
  if (!fs.existsSync(filename)) return null;

  // 2. Validate manifest structure and replaced migration paths, checksums, and uniqueness.
  const baseline = JSON.parse(fs.readFileSync(filename, 'utf8')) as Partial<Baseline>;
  if (!baseline || !Array.isArray(baseline.replaces)) {
    throw new Error('Invalid database baseline manifest');
  }

  const replacedVersions = new Set<string>();
  for (const replaced of baseline.replaces) {
    if (!replaced || typeof replaced.version !== 'string'
      || (replaced.checksum !== null && (typeof replaced.checksum !== 'string' || !/^[a-f0-9]{64}$/.test(replaced.checksum)))) {
      throw new Error('Invalid replaced migration in baseline manifest');
    }
    migrationFilePath(root, replaced.version);
    if (replacedVersions.has(replaced.version)) throw new Error(`Duplicate replaced migration: ${replaced.version}`);
    replacedVersions.add(replaced.version);
  }

  return { replaces: baseline.replaces };
}

/**
 * Returns true only when applied ledger rows match baseline.replaces 1-for-1 (exact versions and checksums, any order).
 * @example matchesBaselineReplaces([], { replaces: [] }) // false
 */
export function matchesBaselineReplaces(records: AppliedMigration[], baseline: Baseline | null): boolean {
  if (!baseline || baseline.replaces.length === 0) return false;
  if (records.length !== baseline.replaces.length) return false;

  const actual = new Map<string, string | null>();
  for (const record of records) {
    if (actual.has(record.version)) return false;
    actual.set(record.version, record.checksum);
  }

  return baseline.replaces.every(
    expected => actual.has(expected.version) && actual.get(expected.version) === expected.checksum,
  );
}

/**
 * Hashes the complete file bytes as SHA-256 hexadecimal; filesystem errors propagate.
 * @example calculateChecksum('/repo/backend/db/schema/init.sql') // 64 lowercase hexadecimal characters
 */
export function calculateChecksum(filepath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filepath)).digest('hex');
}

/**
 * Resolves a known init, schema/data increment, or legacy filename under the supplied database root; other versions throw.
 * @example migrationFilePath('/repo/db', '001_init.sql') // '/repo/db/migrations/001_init.sql'
 */
export function migrationFilePath(root: string, version: string): string {
  // 1. Accept known init files before checking incremental migration layouts.
  if (INIT_FILE_PATHS.some(file => file === version)) return path.join(root, version);

  // 2. Validate current schema/data paths or a single legacy filename.
  const current = /^(schema|data)\/migrations\/([^/]+)$/.exec(version)?.[2];
  if (current && isValidMigrationFilename(current)) return path.join(root, version);
  if (isValidMigrationFilename(version)) return path.join(root, 'migrations', version);

  // 3. Reject all other layouts, including escaping paths.
  throw new Error(`Invalid migration version: ${version}`);
}

/**
 * Compares applied versions and non-null checksums with repository files, returning drift descriptions without mutation.
 * @example validateAppliedMigrations('/empty/db', []) // []
 */
export function validateAppliedMigrations(root: string, records: AppliedMigration[]): string[] {
  // 1. Resolve the complete valid repository catalog.
  const files = new Set(listMigrationFiles(root));
  const errors: string[] = [];

  // 2. Report missing or changed applied files without modifying history.
  for (const record of records) {
    if (!files.has(record.version)) {
      errors.push(`${record.version}: applied file is missing from the repository`);
      continue;
    }
    if (record.checksum !== null && calculateChecksum(migrationFilePath(root, record.version)) !== record.checksum) {
      errors.push(`${record.version}: checksum differs from the applied migration`);
    }
  }

  return errors;
}

/**
 * Accepts a single SQL filename without directory separators or leading punctuation.
 * @example isValidMigrationFilename('../init.sql') // false
 */
function isValidMigrationFilename(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_.-]*\.sql$/.test(value);
}

/**
 * Lists validated regular SQL files in a database-relative directory; missing directories yield an empty list.
 * @example listSqlFiles('/repo/db', 'schema/migrations') // versions prefixed with schema/migrations/
 */
function listSqlFiles(root: string, directory: string): string[] {
  // 1. Skip optional migration directories that do not exist.
  const fullPath = path.join(root, directory);
  if (!fs.existsSync(fullPath)) return [];

  // 2. Accept only regular SQL files with valid migration names.
  return fs.readdirSync(fullPath).filter(file => file.endsWith('.sql')).map(file => {
    if (!isValidMigrationFilename(file) || !fs.lstatSync(path.join(fullPath, file)).isFile()) {
      throw new Error(`Invalid migration file: ${directory}/${file}`);
    }
    return directory === 'migrations' ? file : `${directory}/${file}`;
  });
}
