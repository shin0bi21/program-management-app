// Plans a dated, numbered migration file; its first statement fails until the author finishes it.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createEmptyPlan, pathExists, type ScaffoldPlan, type ScaffoldWorkspace } from '../shared/workspace.ts';

export const MIGRATIONS_ROOT = 'backend/db';

/** Each migration kind's folder, filename prefix, and starting SQL. */
const MIGRATIONS = {
  table: { folder: 'schema', prefix: 'create_', render: renderTable },
  change: { folder: 'schema', prefix: '', render: () => '-- Change a table, column, constraint, or index.' },
  data: { folder: 'data', prefix: '', render: () => '-- Change existing rows or seed data.' },
} as const;

type MigrationKind = keyof typeof MIGRATIONS;

export const migrationKinds = Object.keys(MIGRATIONS);

/** Checks a CLI name against the migration kinds. @example isMigrationKind('table') // true */
export function isMigrationKind(kind: string): kind is MigrationKind {
  return Object.hasOwn(MIGRATIONS, kind);
}

/**
 * Plans the next migration file for today.
 * @example planMigration(workspace, 'table', 'budgets') // 2026-12-30_3_create_budgets.sql
 */
export function planMigration(workspace: ScaffoldWorkspace, kind: MigrationKind, name: string): ScaffoldPlan {
  const { folder, prefix, render } = MIGRATIONS[kind];
  const databaseRoot = join(workspace.repoRoot, MIGRATIONS_ROOT);
  const today = new Date().toLocaleDateString('sv-SE');
  const filename = `${today}_${nextNumber(databaseRoot, today)}_${prefix}${name}.sql`;
  const plan = createEmptyPlan();

  plan.set(join(databaseRoot, folder, 'migrations', filename), `-- Remove this line once the migration is finished.
DO $$ BEGIN RAISE EXCEPTION '${filename} is not built yet.'; END $$;

${render(name)}
`);
  return plan;
}

/** Finds the next number for a date, which schema and data migrations share. @example nextNumber(databaseRoot, '2026-12-30') // 3 */
function nextNumber(databaseRoot: string, date: string): number {
  const used = ['schema', 'data']
    .map(folder => join(databaseRoot, folder, 'migrations'))
    .filter(pathExists)
    .flatMap(directory => readdirSync(directory))
    .filter(file => file.startsWith(`${date}_`))
    .map(file => Number(file.split('_')[1]));
  return Math.max(0, ...used) + 1;
}

/** Renders a new audited table with the standard columns. @example renderTable('budgets') */
function renderTable(table: string): string {
  return `CREATE TABLE ${table} (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Add the record's columns here, in the order the page shows them.
  LIKE base_table INCLUDING ALL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Index the foreign keys and the columns you filter by.

SELECT enable_audit('public.${table}');`;
}
