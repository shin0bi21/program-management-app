import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // The backend's contracts live outside this package; resolve their packages from this one.
  resolve: { dedupe: ['zod'] },
  server: {
    host: '0.0.0.0',
    port: 5173,
    fs: { allow: ['.', '../backend/src/contracts'] },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts'],
    exclude: [...configDefaults.exclude, 'playwright/**'],
  },
})
