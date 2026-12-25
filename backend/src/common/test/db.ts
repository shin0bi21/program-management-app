/**
 * Shared database helpers for all test suites.
 * Provides: seedTestUser, deleteTestUser, and the fixture sql client.
 */
import type { ProgramCycleKey } from '../../features/programming/programs/common/contracts/programCycle.schemas.ts';
import bcrypt from 'bcryptjs';
import postgres from 'postgres';
import { clientOptions } from '../db/client.ts';
import { requireEnv } from '../utils/env.ts';

/**
 * Test setup and cleanup client. Its session sets `app.audit_writes`, so direct
 * fixture writes pass the audit triggers while app code keeps the strict client that requires `transaction()`.
 */
export const sql = postgres(requireEnv('DATABASE_URL'), {
  ...clientOptions,
  connection: { application_name: 'myapp_backend_test_fixtures', 'app.audit_writes': 'on' },
});

// ─── Types ───────────────────────────────────────────────────────────────────

export interface SeededUser {
  userId: string;
  email: string;
  password: string;        // plaintext — for login tests
  firstName: string;
  lastName: string;
  role: string;
}

export interface SeedOverrides {
  email?: string;
  password?: string;
  firstName?: string;
  lastName?: string;
  role?: 'admin' | 'project_manager' | 'staff' | 'youth';
}

// ─── Defaults ────────────────────────────────────────────────────────────────

const DEFAULTS = {
  password: 'TestPassword123!',
  firstName: 'Test',
  lastName: 'User',
  role: 'admin' as const,
};

// ─── Seed a user into the DB ─────────────────────────────────────────────────

export async function seedTestUser(overrides: SeedOverrides = {}): Promise<SeededUser> {
  const data = {
    ...DEFAULTS,
    email: `seed-${Date.now()}-${Math.random().toString(36).slice(2)}@test.local`,
    ...overrides,
  };

  const passwordHash = await bcrypt.hash(data.password, 10);

  const [roleRow] = await sql<{ id: string }[]>`SELECT id FROM user_roles WHERE name = ${data.role}`;
  if (!roleRow) throw new Error(`Role '${data.role}' not found in user_roles`);

  const [user] = await sql<{ id: string }[]>`
    INSERT INTO users (first_name, last_name, role_id)
    VALUES (${data.firstName}, ${data.lastName}, ${roleRow.id})
    RETURNING id
  `;
  if (!user) throw new Error(`Failed to seed test user for ${data.email}`);

  await sql`
    INSERT INTO user_credentials (user_id, email, password_hash, email_verified, status)
    VALUES (${user.id}, ${data.email}, ${passwordHash}, false, 'active')
  `;

  return {
    userId: user.id,
    email: data.email,
    password: data.password,
    firstName: data.firstName,
    lastName: data.lastName,
    role: data.role,
  };
}

// ─── Delete a seeded user (cascade-safe) ─────────────────────────────────────

export async function deleteTestUser(userId: string): Promise<void> {
  await sql`DELETE FROM user_auth_codes WHERE user_id = ${userId}`;
  await sql`DELETE FROM user_refresh_tokens WHERE user_id = ${userId}`;
  await sql`DELETE FROM user_password_reset_tokens WHERE user_id = ${userId}`;
  await sql`DELETE FROM user_trusted_devices WHERE user_id = ${userId}`;
  await sql`DELETE FROM system_revoked_tokens WHERE user_id = ${userId}`;
  await sql`DELETE FROM user_credentials WHERE user_id = ${userId}`;
  await sql`DELETE FROM users WHERE id = ${userId}`;
}

export async function seedTestProgramCycle(input: {
  programId: string;
  name?: string;
  startsOn?: string;
  endsOn?: string;
}): Promise<ProgramCycleKey> {
  const name = input.name ?? `Test Cycle ${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const [cycle] = await sql<{ id: string }[]>`
    INSERT INTO program_cycles (title, starts_on, ends_on)
    VALUES (
      ${name},
      ${input.startsOn ?? '2026-01-01'},
      ${input.endsOn ?? '2026-12-31'}
    )
    RETURNING id
  `;
  if (!cycle) throw new Error(`Failed to seed test program cycle ${name}`);
  await sql`
    INSERT INTO program_cycle_assignments (program_id, cycle_id)
    VALUES (${input.programId}, ${cycle.id})
  `;
  return { programId: input.programId, cycleId: cycle.id };
}

export async function deleteTestProgramCycle(programId: string, cycleId: string): Promise<void> {
  await sql`DELETE FROM program_cycle_assignments WHERE program_id = ${programId} AND cycle_id = ${cycleId}`;
  await sql`DELETE FROM program_cycles WHERE id = ${cycleId}`;
}
