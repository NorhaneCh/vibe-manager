/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // En local, /api est redirigé vers l'API FastAPI
    proxy: { '/api': 'http://localhost:8000' },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    reporters: ['default', 'junit'],
    outputFile: { junit: '../.vibe/junit-frontend.xml' },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/vite-env.d.ts'],
      // Format lu par le plugin Vibe Manager (compétence coverage)
      reporter: ['text-summary', 'json-summary', 'html'],
      reportsDirectory: '../.vibe/coverage-js',
    },
  },
})
