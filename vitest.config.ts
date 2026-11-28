import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Unit, installer and smoke-render tests. Render tests opt into jsdom with a
// `// @vitest-environment jsdom` docblock; everything else runs in plain Node.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    css: false,
    testTimeout: 30_000,
    // Rebuilds packages/ (chart manifest, kit copies) once before the run.
    globalSetup: ['tests/global-setup.ts'],
  },
})
