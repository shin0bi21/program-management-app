import { globSync } from 'node:fs'
import { resolve } from 'node:path'
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

const backendSource = resolve(import.meta.dirname, '../backend/src')
const backendContractDirectories = [
  'common/contracts',
  ...globSync('features/*/**/contracts', { cwd: backendSource }),
].map(directory => resolve(backendSource, directory))

export default defineConfig({
  plugins: [react()],
  // The backend's contracts live outside this package; resolve their packages from this one.
  resolve: { dedupe: ['zod'] },
  server: {
    host: '0.0.0.0',
    port: 5173,
    fs: { allow: ['.', ...backendContractDirectories] },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts'],
    exclude: [...configDefaults.exclude, 'playwright/**'],
  },
})
