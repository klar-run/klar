import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Not a test run: executes scripts/chart-manifest.ts through Vite so that `@/` imports and TSX
// resolve, which lets the generator import the live chart catalog. Used by `npm run build:packages`.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['scripts/chart-manifest.ts'],
    environment: 'jsdom',
    css: false,
    testTimeout: 120_000,
    watch: false,
  },
})
