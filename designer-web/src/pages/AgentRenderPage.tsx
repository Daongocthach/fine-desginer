import { useEffect, useMemo, useRef } from 'react'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { WidgetSampleModeContext } from '@/features/widgets/hooks/useWidgetSampleMode'
import { screenBackground, screenThemeOf } from '@/features/screens/utils/screen-theme.utils'
import { agentRenderWidgets, waitForRenderImages } from './agent-render.utils'

const closePopup = () => undefined

/** Public draft canvas without project queries, scripts or live subscriptions. */
export default function AgentRenderPage() {
  const input = window.__FINE_AGENT_RENDER__
  const stage = useRef<HTMLDivElement>(null)
  const widgets = useMemo(() => (input ? agentRenderWidgets(input) : []), [input])
  useEffect(() => {
    window.__FINE_AGENT_RENDER_READY__ = false
    if (!input || !stage.current) return
    let controller = new AbortController()
    const node = stage.current
    let timer: ReturnType<typeof setTimeout>
    const settle = () => {
      controller.abort()
      controller = new AbortController()
      window.__FINE_AGENT_RENDER_READY__ = false
      clearTimeout(timer)
      timer = setTimeout(() => void waitForRenderImages(node, controller.signal), 200)
    }
    const observer = new MutationObserver(settle)
    observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] })
    settle()
    return () => {
      clearTimeout(timer)
      observer.disconnect()
      controller.abort()
      window.__FINE_AGENT_RENDER_READY__ = false
    }
  }, [input])
  if (!input) return null
  const screen = input.document.screen ?? {}
  const theme = screenThemeOf(screen.config)
  return (
    <WidgetSampleModeContext.Provider value={true}>
      <div
        ref={stage}
        data-agent-render-stage
        data-hmi-theme={theme}
        className="relative overflow-hidden"
        style={{
          width: input.width,
          height: input.height,
          background: screenBackground(screen),
          colorScheme: theme,
        }}
      >
        <RuntimeWidgetCanvas
          widgets={widgets}
          width={input.width}
          height={input.height}
          popupStack={[]}
          onClosePopup={closePopup}
        />
      </div>
    </WidgetSampleModeContext.Provider>
  )
}
