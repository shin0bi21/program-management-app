#!/usr/bin/env node

/**
 * SEED ADMIN — creates the configured administrator without changing an existing account.
 * Also exports `seedAdmin` for shared use by local import preparation (caller owns the transaction).
 */

import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import postgres, { type Sql } from 'postgres';
import { requireEnv } from '../../src/common/utils/env.ts';

export interface AdminConfiguration {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface AdminSeedResult {
  created: boolean;
  userId: string;
}

export interface AdminSeedOptions {
  resetExisting?: boolean;
}

interface AdminSeedConfiguration extends AdminConfiguration {
  databaseUrl: string;
}

/**
 * Creates the configured administrator in one transaction, reports whether it already existed, and always closes its connection.
 * @example // npm run seed:admin preserves an existing account's credentials.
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
    // 1. Require complete administrator configuration before opening the connection.
    const configuration = adminSeedConfiguration();
    const sql = postgres(configuration.databaseUrl, { max: 1 });

    try {
      // 2. Seed inside one transaction, preserving existing accounts by default.
      const result = await sql.begin(transaction => {
        // Match the application adapter for postgres.js transaction callable typings.
        return seedAdmin(transaction as unknown as typeof sql, configuration);
      });

      // 3. Report whether the administrator was created or already existed.
      if (!result.created) {
        console.log(`Account already exists for ${configuration.email}; credentials were left unchanged.`);
        return;
      }

      console.log(`Admin user created: ${configuration.email}`);
      console.log(`Name: ${configuration.firstName} ${configuration.lastName}`);
      console.log('Admin can now log in with the configured credentials.');
    } finally {
      // 4. Close the owned connection on every path.
      await sql.end({ timeout: 5 });
    }
  } catch {
    // Database exceptions may contain query values, including credential material.
    console.error('Admin seeding failed. Verify the database init, DATABASE_URL, and ADMIN_* configuration.');
    process.exitCode = 1;
  }
}

/**
 * Describes the command and its required configuration without opening a connection.
 * @example usage().includes('--help') // true
 */
function usage(): string {
  return `Usage: npm run seed:admin -- [--help]

Creates the configured administrator; existing credentials remain unchanged.
Requires DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_FIRST_NAME, and ADMIN_LAST_NAME.
  -h, --help  Show help without reading configuration or opening a connection.`;
}

/**
 * Reads required database and administrator environment values; missing configuration throws before any database connection.
 * @example adminSeedConfiguration().firstName // configured ADMIN_FIRST_NAME
 */
function adminSeedConfiguration(): AdminSeedConfiguration {
  return {
    databaseUrl: requireEnv('DATABASE_URL'),
    email: requireEnv('ADMIN_EMAIL'),
    password: requireEnv('ADMIN_PASSWORD'),
    firstName: requireEnv('ADMIN_FIRST_NAME'),
    lastName: requireEnv('ADMIN_LAST_NAME'),
  };
}

/**
 * Seeds an administrator within the caller's active transaction using configured identity and credentials.
 * Existing accounts are preserved unless resetExisting is enabled; missing admin roles throw.
 * @example await seedAdmin(transaction, configuration) // { created: false, userId } for an existing account
 */
export async function seedAdmin(
  transaction: Sql,
  configuration: AdminConfiguration,
  options: AdminSeedOptions = {},
): Promise<AdminSeedResult> {
  // 1. Choose whether an existing administrator may be reset.
  const { resetExisting = false } = options;

  // 2. Lock and look up the same normalized identity within the caller transaction.
  // Normalize the lock key and lookup together so case variants cannot race.
  const email = configuration.email.trim();
  await transaction`SELECT pg_advisory_xact_lock(hashtextextended(${email.toLowerCase()}, 0))`;
  // Tag the caller's transaction so the audit triggers record these writes instead of rejecting them.
  await transaction`SELECT set_config('app.audit_operation', COALESCE(NULLIF(current_setting('app.audit_operation', true), ''), 'admin.seed'), true)`;

  const [existing] = await transaction<{ user_id: string }[]>`
    SELECT user_id FROM user_credentials WHERE lower(email) = lower(${email}) FOR UPDATE
  `;
  if (existing && !resetExisting) return { created: false, userId: existing.user_id };

  // 3. Require the admin role and hash credentials only when a write is needed.
  const [role] = await transaction<{ id: string }[]>`SELECT id FROM user_roles WHERE name = 'admin'`;
  if (!role) throw new Error('Admin role not found. Apply the database init before seeding an administrator.');

  const passwordHash = await bcrypt.hash(configuration.password, 10);
  // 4. Reset the selected account only when the caller enabled that mode.
  if (existing) {
    await transaction`UPDATE users SET role_id = ${role.id} WHERE id = ${existing.user_id}`;
    await transaction`UPDATE user_credentials SET password_hash = ${passwordHash}, status = 'active',
      email_verified = TRUE WHERE user_id = ${existing.user_id}`;
    return { created: false, userId: existing.user_id };
  }

  // 5. Create the user and credentials together in the caller transaction.
  const userId = crypto.randomUUID();
  await transaction`INSERT INTO users (id, first_name, last_name, role_id)
    VALUES (${userId}, ${configuration.firstName}, ${configuration.lastName}, ${role.id})`;
  await transaction`INSERT INTO user_credentials (user_id, email, password_hash, email_verified, status)
    VALUES (${userId}, ${email}, ${passwordHash}, TRUE, 'active')`;

  return { created: true, userId };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
