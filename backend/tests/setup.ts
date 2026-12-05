// Test setup - runs before all tests, after tests/env.ts has loaded the test environment.
import { afterAll, beforeAll, vi } from 'vitest';
import { sql } from '../src/db/client';
import { deleteTestDefaults, seedTestDefaults } from './shared/seedTestDefaults';

let testDefaults: Awaited<ReturnType<typeof seedTestDefaults>> | undefined;

// Suppress console noise in test output. Tests that need to assert on log
// calls should re-spy locally with a mock implementation in their own file.
beforeAll(async () => {
  // Hard guard on the open connection, not only the environment variable.
  const [{ database }] = await sql<{ database: string }[]>`SELECT current_database() AS database`;
  if (!database.endsWith('_test')) {
    throw new Error(`Refusing to run tests: connected to non-test database "${database}".`);
  }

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

  // Close database connection
  await sql.end({ timeout: 5 });
});
