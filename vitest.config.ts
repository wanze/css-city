import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// The sim modules are pure (no DOM, no Vue), so the default Node environment is
// enough. We only re-declare the `@` alias here so test imports resolve the same
// way the app's vite.config.ts does.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
  },
})
