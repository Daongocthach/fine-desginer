import path from 'path'
import { defineConfig, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { lucideIconChunks } from './vite.lucide-chunks'

/** Accept any host used to access this site. */
const allowedHosts = true as const

/** Backend proxy shared by `vite` (dev) and `vite preview` (production build). */
const proxy: Record<string, ProxyOptions> = {
  '/api': {
    target: 'http://localhost:3000',
    changeOrigin: true,
    // Live tag values: /api/tag-values/ws
    ws: true,
  },
  '/uploads': {
    target: 'http://localhost:3000',
    changeOrigin: true,
  },
  // The server serves the Runtime build of the active release (/runtime/:projectId)
  // and the static files of releases. FINE_RUNTIME_DEV=spa keeps /runtime/* in this
  // dev server instead (to work on the runtime UI with hot reload).
  [process.env.FINE_RUNTIME_DEV === 'spa' ? '^/runtime-(releases|template)/' : '^/runtime(/|-releases/|-template/)']: {
    target: 'http://localhost:3000',
    changeOrigin: true,
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    // Shown in the sidebar footer as the date this build was made.
    __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: lucideIconChunks(__dirname),
      },
    },
  },
  server: {
    port: 5173,
    allowedHosts,
    proxy,
  },
  // Share this (not the dev server) over ngrok: a few bundled files instead of ~1800 modules.
  preview: {
    port: 4173,
    allowedHosts,
    proxy,
  },
})
