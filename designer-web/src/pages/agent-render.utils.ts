import { setAssetUrlRewriter } from '@/services/api'
import type { SaveScreenDesignPayload } from '@/features/screens/types'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import type { WidgetCreateInput } from '@/features/widgets/types'
import { useAuthStore } from '@/providers/auth/authStore'

export interface AgentRenderInput {
  document: SaveScreenDesignPayload
  projectId: string
  width: number
  height: number
}

declare global {
  interface Window {
    __FINE_AGENT_RENDER__?: AgentRenderInput
    __FINE_AGENT_RENDER_READY__?: boolean
  }
}

/** Called during router initialization, before AuthProvider tries cookie restore. */
export function prepareAgentRenderRoute() {
  if (window.location.pathname !== '/agent-render') return
  useAuthStore.getState().clearSession()
  // Resolve asset: ids without passing projectId to renderers that would start API queries.
  setAssetUrlRewriter((path) => {
    const assetId = /^asset:([\w-]+)$/.exec(path)?.[1]
    const projectId = window.__FINE_AGENT_RENDER__?.projectId
    if (assetId && projectId) return `/uploads/projects/${encodeURIComponent(projectId)}/assets/${assetId}.webp`
    return path.startsWith('/uploads/') ? path : undefined
  })
}

export function agentRenderWidgets(input: AgentRenderInput) {
  return input.document.widgets.map((widget) => normalizeWidget(widget as WidgetCreateInput))
}

/** Image failures count as settled too; a missing asset must not hang the renderer. */
export async function waitForRenderImages(stage: HTMLElement, signal: AbortSignal) {
  const images = Array.from(stage.querySelectorAll('img'))
  await Promise.all(
    images.map(
      (image) =>
        new Promise<void>((resolve) => {
          if (image.complete || signal.aborted) return resolve()
          const done = () => {
            image.removeEventListener('load', done)
            image.removeEventListener('error', done)
            signal.removeEventListener('abort', done)
            resolve()
          }
          image.addEventListener('load', done, { once: true })
          image.addEventListener('error', done, { once: true })
          signal.addEventListener('abort', done, { once: true })
        }),
    ),
  )
  await document.fonts?.ready
  if (!signal.aborted) window.__FINE_AGENT_RENDER_READY__ = true
}
