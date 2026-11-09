import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/i18n/config'
// Bundled font: plants often run without Internet access.
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@/styles/fonts.css'
import '@/styles/globals.css'
import '@/styles/designer.css'
import {
  createReleaseAssetRewriter,
  readRuntimeBuildMeta,
  type RuntimeReleaseConfig,
} from '@/features/runtime/utils/runtime-release.utils'
import { setAssetUrlRewriter } from '@/services/api'
import { RuntimeApp } from './RuntimeApp'

/** Media of the release (dist/runtime-config.json); the shared template has none. */
async function loadReleaseConfig(base: string): Promise<RuntimeReleaseConfig | null> {
  if (!base) return null
  try {
    const response = await fetch(`${base}runtime-config.json`, { credentials: 'same-origin' })
    return response.ok ? ((await response.json()) as RuntimeReleaseConfig) : null
  } catch {
    return null
  }
}

async function start() {
  const rootElement = document.getElementById('root')
  if (!rootElement) throw new Error('Missing #root element')
  const meta = readRuntimeBuildMeta()
  const config = meta.releaseId ? await loadReleaseConfig(meta.base) : null
  if (config && config.releaseId === meta.releaseId) setAssetUrlRewriter(createReleaseAssetRewriter(meta.base, config))
  createRoot(rootElement).render(
    <StrictMode>
      <RuntimeApp releaseId={meta.releaseId || undefined} projectId={meta.projectId || undefined} />
    </StrictMode>,
  )
}

void start()
