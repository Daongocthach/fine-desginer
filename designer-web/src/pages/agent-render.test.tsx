import { resolveApiAssetUrl, setAssetUrlRewriter } from '@/services/api'
import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AgentRenderPage from './AgentRenderPage'
import { agentRenderWidgets, prepareAgentRenderRoute, waitForRenderImages } from './agent-render.utils'
import { resetAuthStore, useAuthStore } from '@/providers/auth/authStore'

vi.mock('@/features/widgets/components/RuntimeWidgetCanvas', () => ({ RuntimeWidgetCanvas: () => <div /> }))

afterEach(() => {
  delete window.__FINE_AGENT_RENDER__
  delete window.__FINE_AGENT_RENDER_READY__
  vi.useRealTimers()
  window.history.replaceState({}, '', '/')
  resetAuthStore()
  setAssetUrlRewriter(null)
})

describe('agent render page', () => {
  it('renders nothing without injected document and leaves readiness false', () => {
    expect(render(<AgentRenderPage />).container).toBeEmptyDOMElement()
    expect(window.__FINE_AGENT_RENDER_READY__).toBe(false)
  })
  it('uses position normalization and signals ready after images settle', async () => {
    window.__FINE_AGENT_RENDER__ = {
      document: {
        widgets: [
          {
            id: 'w',
            name: 'Draft',
            type: 'TEXT',
            position: { x: 12, y: 20, width: 100, height: 40, rotation: 0, zIndex: 1 },
          },
        ],
      },
      projectId: 'p',
      width: 640,
      height: 480,
    }
    expect(agentRenderWidgets(window.__FINE_AGENT_RENDER__)[0]).toMatchObject({ x: 12, y: 20, name: 'Draft' })
    vi.useFakeTimers()
    const view = render(<AgentRenderPage />)
    expect(view.container.firstChild).toHaveStyle({ width: '640px', height: '480px' })
    expect(window.__FINE_AGENT_RENDER_READY__).toBe(false)
    await act(() => vi.advanceTimersByTimeAsync(201))
    expect(window.__FINE_AGENT_RENDER_READY__).toBe(true)
    view.unmount()
    expect(window.__FINE_AGENT_RENDER_READY__).toBe(false)
  })
  it.each(['load', 'error'])('waits for image %s, handles failures without hanging', async (event) => {
    const stage = document.createElement('div')
    const image = document.createElement('img')
    Object.defineProperty(image, 'complete', { value: false })
    stage.append(image)
    const pending = waitForRenderImages(stage, new AbortController().signal)
    await Promise.resolve()
    expect(window.__FINE_AGENT_RENDER_READY__).not.toBe(true)
    image.dispatchEvent(new Event(event))
    await pending
    expect(window.__FINE_AGENT_RENDER_READY__).toBe(true)
  })
  it('resolves project assets through /uploads without enabling project queries', () => {
    window.history.replaceState({}, '', '/agent-render')
    window.__FINE_AGENT_RENDER__ = { document: { widgets: [] }, projectId: 'project', width: 100, height: 100 }
    prepareAgentRenderRoute()
    expect(resolveApiAssetUrl('asset:picture')).toBe(
      `${window.location.origin}/uploads/projects/project/assets/picture.webp`,
    )
  })
  it('does not set ready after unmount/abort', async () => {
    const controller = new AbortController()
    controller.abort()
    await waitForRenderImages(document.createElement('div'), controller.signal)
    expect(window.__FINE_AGENT_RENDER_READY__).not.toBe(true)
  })
  it('skips session restore only on the public render route', () => {
    prepareAgentRenderRoute()
    expect(useAuthStore.getState().status).toBe('idle')
    window.history.replaceState({}, '', '/agent-render')
    prepareAgentRenderRoute()
    expect(useAuthStore.getState().beginRestore()).toBeNull()
  })
})
