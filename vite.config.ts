/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** El esqueleto de arranque y el de React salen del mismo archivo. */
const appSkeleton = {
  name: 'app-skeleton',
  transformIndexHtml(html: string) {
    const file = new URL('./src/features/loading/app-skeleton.html', import.meta.url)
    return html.replace('<!--app-skeleton-->', () => readFileSync(file, 'utf8').trim())
  },
}

export default defineConfig({
  plugins: [appSkeleton, react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    // Varios tests generan archivos .xlsx reales con ExcelJS, que es pesado;
    // con la maquina cargada los 5 s por defecto se quedan cortos.
    testTimeout: 20_000,
  },
})
