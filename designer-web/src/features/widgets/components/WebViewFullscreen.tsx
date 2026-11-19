import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Maximize2, Minimize2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'

type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void }
type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => void }

function fullscreenElementOf(doc: FullscreenDocument): Element | null {
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null
}

/**
 * Web view with a full-screen button (runtime only, `fullscreenButton` on the widget):
 * the button puts the shown page on the whole monitor; the same button or Esc leaves.
 * Without the button the frames are returned as they are.
 */
export function WebViewFullscreen({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const doc = document as FullscreenDocument
    const update = () => setActive(Boolean(ref.current) && fullscreenElementOf(doc) === ref.current)
    doc.addEventListener('fullscreenchange', update)
    doc.addEventListener('webkitfullscreenchange', update)
    return () => {
      doc.removeEventListener('fullscreenchange', update)
      doc.removeEventListener('webkitfullscreenchange', update)
    }
  }, [enabled])

  if (!enabled) return <>{children}</>

  const toggle = () => {
    const doc = document as FullscreenDocument
    const element = ref.current as FullscreenElement | null
    if (!element) return
    if (fullscreenElementOf(doc) === element) {
      if (doc.exitFullscreen) void doc.exitFullscreen().catch(() => undefined)
      else doc.webkitExitFullscreen?.()
      return
    }
    if (element.requestFullscreen) void element.requestFullscreen().catch(() => undefined)
    else element.webkitRequestFullscreen?.()
  }
  const label = t(active ? 'widgets.webView.exitFullscreen' : 'widgets.webView.enterFullscreen')

  return (
    <div ref={ref} className="relative h-full w-full bg-background">
      {children}
      <Button
        type="button"
        variant="secondary"
        size="icon-sm"
        title={label}
        aria-label={label}
        aria-pressed={active}
        onClick={toggle}
        className="absolute bottom-3 right-3 z-10 opacity-60 shadow-md transition-opacity hover:opacity-100 focus-visible:opacity-100"
      >
        {active ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
      </Button>
    </div>
  )
}
