#!/usr/bin/env node

/**
 * LOCAL IMPORT PREPARATION — replace imported authentication for local use.
 *
 * Called by import-server-data.sh after restore and strict migrations, before
 * database activation. Business records stay intact; copied passwords and
 * tokens are disabled, and the configured local admin is created or reset.
 *
 * Flow: validate arguments/help and staging isolation, replace authentication,
 * then report success. All database changes share one transaction.
 * See usage() for commands and required configuration.
 */

import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { seedAdmin } from './seed-admin.ts';

interface LocalImportConfiguration {
  databaseUrl: string;
  adminEmail: string;
  adminPassword: string;
  adminFirstName: string;
  adminLastName: string;
}

/**
 * Validates the CLI and staging target, replaces copied authentication, and reports success.
 * @example main() // with --help, prints requirements without database access.
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log(usage());
    return;
  }
  if (args.length > 0) {
    console.error(`ERROR: Unknown argument: ${args[0]}\n${usage()}`);
    process.exitCode = 2;
    return;
  }

  try {
    const configuration = localImportConfiguration(process.env);
    await prepareLocalImport(configuration);
    console.log('Local imported authentication prepared. Only the configured local administrator can sign in.');
  } catch {
    // Database exceptions can include restored values; keep production data out of terminal logs.
    console.error('Local import preparation failed. Verify the staging database and local administrator configuration.');
    process.exitCode = 1;
  }
}

/**
 * Describes the command and its required configuration without opening a connection.
 * @example usage().includes('--help') // true
 */
function usage(): string {
  return `Usage: npx tsx db/scripts/import-data.ts [--help]

Prepares copied authentication on a local staging database in one transaction.
Requires NODE_ENV=development, DISABLE_OUTBOUND=true, a DATABASE_URL for
local_snapshot_* on db:5432, ADMIN_EMAIL and ADMIN_PASSWORD.
Optional ADMIN_FIRST_NAME and ADMIN_LAST_NAME set the local administrator name.
  -h, --help  Show help without database access.`;
}

/**
 * Validates development isolation, a local staging URL, and administrator credentials from the supplied environment; invalid settings throw.
 * @example localImportConfiguration(env).adminFirstName // 'Local' when ADMIN_FIRST_NAME is omitted
 */
function localImportConfiguration(env: NodeJS.ProcessEnv): LocalImportConfiguration {
  // 1. Require development mode and outbound isolation before accepting a target.
  if (env.NODE_ENV !== 'development') {
    throw new Error('Import preparation requires NODE_ENV=development');
  }
  if (env.DISABLE_OUTBOUND !== 'true') {
    throw new Error('Import preparation requires DISABLE_OUTBOUND=true');
  }
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');

  // 2. Restrict the target to the local staging database on the db service.
  const databaseUrl = new URL(env.DATABASE_URL);

  if (
    !['postgres:', 'postgresql:'].includes(databaseUrl.protocol)
    || databaseUrl.hostname !== 'db'
    || (databaseUrl.port !== '' && databaseUrl.port !== '5432')
    || !/^\/local_snapshot_[a-z0-9_]+$/.test(databaseUrl.pathname)
    || databaseUrl.search !== ''
    || databaseUrl.hash !== ''
  ) {
    throw new Error('Import preparation only accepts a staging database named local_snapshot_* on db:5432');
  }

  // 3. Require local credentials before returning administrator configuration.
  if (!env.ADMIN_EMAIL?.trim() || !env.ADMIN_PASSWORD) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured for the local administrator');
  }

  return {
    databaseUrl: env.DATABASE_URL,
    adminEmail: env.ADMIN_EMAIL.trim(),
    adminPassword: env.ADMIN_PASSWORD,
    adminFirstName: env.ADMIN_FIRST_NAME || 'Local',
    adminLastName: env.ADMIN_LAST_NAME || 'Administrator',
  };
}

/**
 * Replaces copied authentication and resets the local administrator in one transaction on a validated staging configuration; always closes its connection.
 * @example await prepareLocalImport(configuration) // copied logins disabled, configured local admin enabled
 */
async function prepareLocalImport(configuration: LocalImportConfiguration): Promise<void> {
  // 1. Open a single owned connection for the validated staging database.
  const sql = postgres(configuration.databaseUrl, { max: 1 });

  try {
    // 2. Replace copied authentication and seed the local administrator in one transaction.
    await sql.begin(async tx => {
      // Match the application transaction adapter for the postgres.js callable-typing issue.
      const trx = tx as unknown as typeof sql;
      // Tag the transaction so the audit triggers record these writes instead of rejecting them.
      await trx`SELECT set_config('app.audit_operation', 'import.prepare', true)`;

      // 2.1. Discard copied tokens and passwords while preserving business records and account state.
      await trx`TRUNCATE user_refresh_tokens, user_auth_codes, user_password_reset_tokens,
        user_trusted_devices, system_revoked_tokens`;
      await trx`UPDATE user_credentials SET password_hash = '!local-snapshot-disabled',
        failed_login_attempts = 0, locked_until = NULL, last_login = NULL`;

      // 2.2. Create or reset the configured local administrator in the same transaction.
      await seedAdmin(trx, {
        email: configuration.adminEmail,
        password: configuration.adminPassword,
        firstName: configuration.adminFirstName,
        lastName: configuration.adminLastName,
      }, { resetExisting: true });
    });
  } finally {
    // 3. Close the owned connection even when preparation fails.
    await sql.end({ timeout: 5 });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
