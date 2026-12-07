import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Tests live beside the code they cover.
    include: ['src/**/*.test.ts', 'db/**/*.test.ts', 'integrations/**/*.test.ts'],
    // env.ts must run first: it loads the test database URL before any import reads it.
    setupFiles: ['./src/common/test/env.ts', './src/common/test/setup.ts'],
    // Suites share one test database, so run files one at a time.
    fileParallelism: false,
    testTimeout: 10_000,
    hookTimeout: 10_000,
    // Quiet console output by default; `npm run test:trace` shows it.
    silent: process.env.TEST_SILENT !== 'false',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/common/types/**', 'src/common/test/**', 'src/**/*.test.ts', 'src/index.ts'],
    },
  },
});
