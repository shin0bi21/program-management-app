// Test setup - runs before all tests, after src/test/env.ts has loaded the test environment.
import { afterAll, beforeAll, vi } from 'vitest';
import { sql as appSql } from '../db/client.ts';
import { sql } from './db.ts';
import { deleteTestDefaults, seedTestDefaults } from './fixtures/defaultFixtures.ts';

let testDefaults: Awaited<ReturnType<typeof seedTestDefaults>> | undefined;
let suiteStartedAt: string | undefined;

// Suppress console noise in test output. Tests that need to assert on log
// calls should re-spy locally with a mock implementation in their own file.
beforeAll(async () => {
  // Hard guard on both open connections, not only the environment variable. The app client's first query also
  // loads postgres.js array types, which `sql.array()` needs before a service sends one.
  for (const client of [appSql, sql]) {
    const [row] = await client<{ database: string }[]>`SELECT current_database() AS database`;
    if (!row?.database.endsWith('_test')) {
      throw new Error(`Refusing to run tests: connected to non-test database "${row?.database ?? 'unknown'}".`);
    }
  }
  // Suites run one at a time, so every audit row written after this belongs to this suite.
  const [started] = await sql<{ suiteStartedAt: string }[]>`SELECT now() AS suite_started_at`;
  suiteStartedAt = started?.suiteStartedAt;

  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});

  testDefaults = await seedTestDefaults();
});

afterAll(() => {
  vi.restoreAllMocks();
});

// Clean up after all tests
afterAll(async () => {
  if (testDefaults) await deleteTestDefaults(testDefaults);
  if (suiteStartedAt) await sql`DELETE FROM audit_log WHERE created_at >= ${suiteStartedAt}`;

  // Close the app and fixture database connections
  await Promise.all([appSql.end({ timeout: 5 }), sql.end({ timeout: 5 })]);
});
