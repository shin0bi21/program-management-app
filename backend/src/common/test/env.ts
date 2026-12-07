// Test environment - runs as its own setup file before any module reads the
// database URL. ES module imports are hoisted, so this must not share a file
// with imports of the database client.
import { config } from 'dotenv';
import { resolve } from 'path';

// Docker-backed local tests must override the backend container's development
// env. In CI, workflow-provided values point at the hosted test service and
// must win over Docker-only hostnames such as `db_test`.
config({
  path: resolve(import.meta.dirname, '../../../.env.test'),
  override: process.env.CI !== 'true',
});

if (!/_test(\b|$)/.test(process.env.DATABASE_URL ?? '')) {
  // Hard guard: never let tests run against a non-test DB. Catches a missing
  // .env.test file or accidental override.
  throw new Error(
    `Refusing to run tests: DATABASE_URL does not look like a test database ` +
    `(expected name to end in _test). Got: ${process.env.DATABASE_URL ?? '<unset>'}`
  );
}
