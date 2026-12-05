import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Discover colocated owner tests and route/integration suites.
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // env.ts must run first: it loads the test database URL before any import reads it.
    setupFiles: ['./tests/env.ts', './tests/setup.ts'],
    // Suites share one test database, so run files one at a time.
    fileParallelism: false,
    testTimeout: 10_000,
    hookTimeout: 10_000,
    // Quiet console output by default; `npm run test:trace` shows it.
    silent: process.env.TEST_SILENT !== 'false',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/types/**', 'src/**/*.test.ts', 'src/index.ts'],
    },
  },
});
