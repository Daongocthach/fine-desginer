import { createHash } from 'node:crypto'
import { readFileSync, renameSync } from 'node:fs'
import path from 'path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { lucideIconChunks } from './vite.lucide-chunks'

/**
 * Runtime build target: the operator view only (src/runtime/main.tsx), without
 * the designer app. The output (dist-runtime/) is the template the server
 * copies into every release build:
 *
 * - `base: './'`: chunks load relative to each other; the server makes the
 *   entry's references absolute for the release (`/runtime-releases/<project>/<release>/`).
 * - `runtime-build.json`: name, version and build id recorded in each release manifest.
 * - `favicon.png`: the FinePro logo; the server swaps the icon link for the
 *   project's own favicon when it has one (release-builder.service.ts).
 */
const outDir = path.resolve(__dirname, 'dist-runtime')
const faviconFile = path.resolve(__dirname, 'public/favicon.png')
const packageJson = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as { version: string }

function runtimeTemplate(): Plugin {
  return {
    name: 'fine-runtime-template',
    apply: 'build',
    // Added after Vite's asset handling so the fixed `./favicon.png` is kept as is.
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        { tag: 'link', attrs: { rel: 'icon', type: 'image/png', href: './favicon.png' }, injectTo: 'head' },
      ],
    },
    generateBundle(_options, bundle) {
      this.emitFile({ type: 'asset', fileName: 'favicon.png', source: readFileSync(faviconFile) })
      const files = Object.keys(bundle).sort()
      const buildId = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'runtime-build.json',
        // features: capabilities the server checks before using a release (root-mode: runs at `/` on a runtime port).
        source: `${JSON.stringify({ name: 'fine-runtime', version: packageJson.version, buildId, features: ['root-mode'] }, null, 2)}\n`,
      })
    },
    closeBundle() {
      renameSync(path.join(outDir, 'runtime.html'), path.join(outDir, 'index.html'))
    },
  }
}

export default defineConfig({
  base: './',
  // Static files of the designer app (docs, icons) are not part of the Runtime.
  publicDir: false,
  plugins: [react(), tailwindcss(), runtimeTemplate()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, 'runtime.html'),
      output: { manualChunks: lucideIconChunks(__dirname) },
    },
  },
})
