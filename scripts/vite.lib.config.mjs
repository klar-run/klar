// Vite (Rolldown) library build for the npm package. Driven by scripts/build-npm.mjs.
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const external = (id) => /^(react|react-dom|clsx|tailwind-merge|lucide-react)(\/|$)/.test(id)

export default defineConfig({
  root,
  configFile: false,
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  publicDir: false,
  build: {
    outDir: process.env.FOLIO_LIB_OUT ?? 'packages/charts/dist',
    emptyOutDir: true,
    minify: false,
    // Unminified, readable output; no source maps keeps the install small.
    sourcemap: false,
    target: 'es2022',
    lib: { entry: 'src/index.ts', formats: ['es'] },
    rollupOptions: {
      external,
      output: {
        preserveModules: true,
        preserveModulesRoot: 'src',
        entryFileNames: '[name].js',
        // Charts use hooks: mark every module as a client module for React Server Components.
        banner: "'use client';",
      },
    },
  },
})
